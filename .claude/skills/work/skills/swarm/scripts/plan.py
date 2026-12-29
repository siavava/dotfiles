#!/usr/bin/env python3
"""The packages of a swarm: their waits, their owners and their state.

usage: plan.py check                       check the package file
       plan.py path                        print the longest chain that is left
       plan.py next                        print what can start, longest first
       plan.py open                        print the open packages and owners
       plan.py launched <wf_ id> <run.js>  record a start
       plan.py done <repo#n> <id> ...      record a delivery
       plan.py done solo:<wf_ id> <id>     record a solo package that you read
       plan.py answer "USER:<text>" "<the user's words>"
       plan.py audit                       find a delivery that is not recorded
       plan.py restore                     build a lost state from the ledger
       plan.py id <repo> <slug>            print the package of a branch
       plan.py waits <repo> <slug>         print what a branch still waits for
       plan.py check-done <repo#n> <id> ...   test a record and write nothing

An agent runs only "open". The operator records each state.
"""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

sys.dont_write_bytecode = True

import config as configuration

CONFIG = configuration.load()
STATE = os.path.join(CONFIG['state'], 'state.json')
RUNS = os.path.join(CONFIG['state'], 'runs.txt')

# The forms of the ledger lines that hold a state. land.sh writes the first.
DELIVERED = re.compile(r'^- [\d: -]+ (?:merged|delivered) (\S+)[^:]*: \[([^]]+)\]')
WF_ID = r'wf_[\w-]+'


def read_packages():
    """Return the packages by id."""
    try:
        with open(CONFIG['packages']) as handle:
            return json.load(handle)
    except (OSError, ValueError) as error:
        configuration.fail(f'{CONFIG["packages"]}: {error}')


def read_state():
    """Return the launched and merged packages and the slots of each run."""
    if not os.path.exists(STATE):
        return {'launched': {}, 'merged': {}, 'slots': {}}

    with open(STATE) as handle:
        return json.load(handle)


def write_state(state):
    """Replace the state file in one step."""
    os.makedirs(CONFIG['state'], exist_ok=True)
    temporary = f'{STATE}.{os.getpid()}'

    with open(temporary, 'w') as handle:
        json.dump(state, handle, indent=1, sort_keys=True)

    os.replace(temporary, STATE)


def ledger_lines():
    """Return the lines of the ledger."""
    try:
        with open(CONFIG['ledger']) as handle:
            return handle.read().splitlines()
    except OSError as error:
        configuration.fail(f'the ledger: {error}')


def write_ledger(text):
    """Add a line to the ledger with the UTC time of this machine."""
    now = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')

    with open(CONFIG['ledger'], 'a') as handle:
        handle.write(f'- {now} {text}\n')


def require_state():
    """Stop when the state file is lost. Merged packages would look ready."""
    if not os.path.exists(STATE) and any(map(DELIVERED.match, ledger_lines())):
        configuration.fail(f'{STATE} is lost, and the ledger holds merges. Run '
                           'plan.py restore, then plan.py audit')


PACKAGES = read_packages()
STATE_NOW = read_state()
MERGED = STATE_NOW['merged']
LAUNCHED = STATE_NOW['launched']


def is_gate(need):
    """Tell if a wait is an answer of the user and not a package."""
    return need.startswith('USER:')


def find_cycle():
    """Return the ids of one circular wait, or an empty list."""
    finished = set()

    def visit(name, trail):
        if name in trail:
            return trail[trail.index(name):] + [name]

        if name in finished or name not in PACKAGES:
            return []

        for need in PACKAGES[name].get('needs', []):
            cycle = visit(need, trail + [name])

            if cycle:
                return cycle

        finished.add(name)
        return []

    for name in PACKAGES:
        cycle = visit(name, [])

        if cycle:
            return cycle

    return []


def ancestors(name):
    """Return each package that must merge before this one."""
    found, queue = set(), [name]

    while queue:
        for need in PACKAGES.get(queue.pop(), {}).get('needs', []):
            if need not in found:
                found.add(need)
                queue.append(need)

    return found


def fixed_part(pattern):
    """Return the part of a pattern before its first wildcard."""
    return re.split(r'[*?\[{]', pattern)[0]


def shared_paths(one, two):
    """Return the patterns of two packages that can name the same file."""
    pairs = []

    for left in PACKAGES[one].get('owns', []):
        for right in PACKAGES[two].get('owns', []):
            a, b = fixed_part(left), fixed_part(right)

            if a.startswith(b) or b.startswith(a):
                pairs.append(left if left == right else f'{left} ~ {right}')

    return pairs


def field_faults():
    """Return the faults that one package shows on its own."""
    faults, slugs = [], {}

    for name, package in PACKAGES.items():
        for field in ('repo', 'slug', 'owns'):
            if not package.get(field):
                faults.append(f'{name}: no "{field}"')

        if package.get('repo') not in CONFIG['repos']:
            faults.append(f'{name}: unknown repository {package.get("repo")}')

        for need in package.get('needs', []):
            if need not in PACKAGES and not is_gate(need):
                faults.append(f'{name}: waits for {need}, which is not listed')

        if not os.path.exists(os.path.join(CONFIG['scopes'], f'{name}.txt')):
            faults.append(f'{name}: no scope file')

        slug = package.get('slug') or ''

        # A colon and a space divide the arguments and the ledger lines.
        if not re.fullmatch(r'[A-Za-z0-9][\w.-]*', name):
            faults.append(f'{name}: the id has a character that is not safe')

        if slug.startswith('join-') or \
                not re.fullmatch(r'[A-Za-z0-9][\w.-]*', slug):
            faults.append(f'{name}: "{slug}" is not a slug of a package')

        if slug in slugs:
            faults.append(f'{name}: has the slug of {slugs[slug]}')

        slugs[slug] = name

    return faults


def check():
    """Print each fault of the package file and return the exit code."""
    faults = field_faults()
    cycle = find_cycle()

    if cycle:
        faults.append(f'circular wait: {" -> ".join(cycle)}')

    before = {name: ancestors(name) for name in PACKAGES}
    left = [name for name in PACKAGES if name not in MERGED]

    for index, one in enumerate(left):
        for two in left[index + 1:]:
            if PACKAGES[one].get('repo') != PACKAGES[two].get('repo'):
                continue

            if one in before[two] or two in before[one]:
                continue

            for pair in shared_paths(one, two):
                faults.append(f'{one} and {two} can run together and own {pair}')

    print('\n'.join(faults + [f'{len(PACKAGES)} packages, {len(faults)} faults']))
    return 1 if faults else 0


def chains():
    """Return, for each package that is left, its longest chain of work."""
    if find_cycle():
        configuration.fail('the packages have a circular wait: run plan.py check')

    after = {name: [] for name in PACKAGES}

    for name, package in PACKAGES.items():
        for need in package.get('needs', []):
            if need in after and name not in MERGED:
                after[need].append(name)

    known = {}

    def chain(name):
        if name not in known:
            tails = [chain(item) for item in after[name]]
            hours, tail = max(tails, default=(0, []))
            own = PACKAGES[name].get('hours', 1)
            known[name] = (own + hours, [name] + tail)

        return known[name]

    return {name: chain(name) for name in PACKAGES if name not in MERGED}


def path():
    """Print the longest chain that is left."""
    left = chains()

    if not left:
        print('each package is merged')
        return

    hours, names = max(left.values())
    print(f'{hours:g} h: {" -> ".join(names)}')


def show_next():
    """Print the packages that can start, and those that nearly can."""
    left = chains()

    for name in sorted(left, key=lambda item: -left[item][0]):
        if name in LAUNCHED:
            continue

        needs = PACKAGES[name].get('needs', [])
        waits = [need for need in needs if need not in MERGED]
        text = f'{name} ({PACKAGES[name].get("repo")}, chain {left[name][0]:g} h)'

        if not waits:
            print('READY', text)
        elif len(waits) <= 2:
            print('near ', text, 'waits for', ', '.join(waits))


def show_open():
    """Print the packages in work now, with the files that they own."""
    names = [name for name in LAUNCHED if name in PACKAGES and name not in MERGED]

    for name in names:
        package = PACKAGES[name]
        owns = ', '.join(package.get('owns', []))
        print(f'{package["repo"]}/{package["slug"]} ({name}): {owns}')

    if not names:
        print('no open package')


def record_start(run, path):
    """Record the packages and the slots of a run from its script."""
    if not re.fullmatch(WF_ID, run):
        configuration.fail(f'"{run}" is not the run id. It starts with wf_')

    with open(path) as handle:
        found = re.search(r'^const CONFIG = (.*?)^// CONFIG:END',
                          handle.read(), re.DOTALL | re.MULTILINE)

    try:
        block = json.loads(found[1])
    except (TypeError, ValueError):
        configuration.fail(f'{path} is not a script of make-run.py')

    names = [package['id'] for package in block['packages']]
    refuse_unknown(names)
    LAUNCHED.update({name: run for name in names})
    STATE_NOW.setdefault('slots', {})[run] = block['heavySlots']

    with open(RUNS, 'a') as handle:
        handle.write(f'{run}\n')

    write_state(STATE_NOW)
    print(f'{run}: {" ".join(names)}, {block["heavySlots"]} slots')


def check_done(source, names):
    """Stop when a delivery names a wrong source or a wrong package."""
    refuse_unknown(names)
    repo = source.split('#')[0]
    solo = re.fullmatch(f'solo:{WF_ID}', source)

    if not solo and not (re.fullmatch(r'[^#]+#\d+', source)
                         and repo in CONFIG['repos']):
        configuration.fail(f'"{source}" is not <repo#n> or solo:<wf_ id>')

    for name in names:
        if (PACKAGES[name].get('kind') == 'solo') != bool(solo):
            configuration.fail(f'{name}: only a solo package takes solo:<wf_ id>')


def record_done(source, names):
    """Record what delivered each package."""
    check_done(source, names)
    MERGED.update({name: source for name in names})
    write_state(STATE_NOW)

    if source.startswith('solo:'):
        write_ledger(f'delivered {source}: [{" ".join(names)}]')


def record_answer(gate, words):
    """Record the words of the user that open a gate."""
    gates = {need for package in PACKAGES.values()
             for need in package.get('needs', []) if is_gate(need)}

    if gate not in gates:
        configuration.fail(f'no package waits for "{gate}"')

    if not words.strip():
        configuration.fail("give the user's own words")

    MERGED[gate] = words
    write_state(STATE_NOW)
    write_ledger(f'answer {json.dumps(gate)}: {json.dumps(words)}')


def restore():
    """Write a new state file from the exact lines of the ledger."""
    if os.path.exists(STATE):
        configuration.fail(f'{STATE} exists. Nothing was changed')

    for line in ledger_lines():
        delivered = DELIVERED.match(line)
        answer = re.match(r'^- [\d: -]+ answer (".*"): (".*")$', line)

        if delivered:
            MERGED.update({name: delivered[1] for name in delivered[2].split()
                           if name in PACKAGES})
        elif answer:
            MERGED[json.loads(answer[1])] = json.loads(answer[2])

    write_state(STATE_NOW)
    print(f'{len(MERGED)} deliveries and answers from the ledger: '
          f'{" ".join(sorted(MERGED))}')
    print('Now run plan.py audit. The starts are lost: read the worktrees, and '
          'give each open package its stage')


def refuse_unknown(names):
    """Stop when an id is in no package, since a wrong id hides a wait."""
    wrong = [name for name in names if name not in PACKAGES]

    if wrong or not names:
        configuration.fail(f'not in the package file: {", ".join(wrong) or "-"}')


def merged_pull_requests(repo):
    """Return the merged pull requests of a repository."""
    command = ['gh', 'pr', 'list', '--repo', repo, '--state', 'merged',
               '--limit', '200', '--json', 'number,headRefName,title,body']
    result = subprocess.run(command, capture_output=True, text=True, timeout=120)

    if result.returncode:
        configuration.fail(f'gh: {result.stderr.strip()[:200]}')

    return json.loads(result.stdout)


def audit():
    """Print each package with a sign of a delivery and no record of it."""
    left = [name for name in PACKAGES if name not in MERGED]
    repos = sorted({PACKAGES[name]['repo'] for name in left})
    signs = []

    with ThreadPoolExecutor() as pool:
        merged = list(pool.map(
            lambda repo: merged_pull_requests(CONFIG['repos'][repo]['gh']), repos))

    for repo, items in zip(repos, merged):
        for item in items:
            text = f'{item["title"]}\n{item["body"]}'
            place = f'{repo}#{item["number"]}'

            for name in left:
                same = PACKAGES[name]['repo'] == repo

                if same and item['headRefName'] == PACKAGES[name]['slug']:
                    signs.append(f'{name}: its branch merged as {place}')
                elif names_package(text, name):
                    signs.append(f'{name}: named in the merged {place}')

    for line in ledger_lines():
        if ' merged ' in line:
            signs += [f'{name}: in the ledger: {line.strip()[:90]}'
                      for name in left if names_package(line, name)]

    signs += solo_signs(left)
    print('\n'.join(signs) or 'no delivery without a record')
    return 1 if signs else 0


def solo_signs(left):
    """Return each solo package whose run ended and that has no record."""
    import agents

    solo = [name for name in left
            if PACKAGES[name].get('kind') == 'solo' and name in LAUNCHED]

    return [f'{name}: its run {LAUNCHED[name]} ended. Read the report, then '
            f'plan.py done solo:{LAUNCHED[name]} {name}'
            for name in solo if not any(agents.at_work(PACKAGES[name]['slug']))]


def on_branch(repo, slug):
    """Return the ids of the packages with this branch."""
    return [name for name, package in PACKAGES.items()
            if (package.get('repo'), package.get('slug')) == (repo, slug)]


def show_waits(repo, slug):
    """Print each wait of the packages of a branch that is still open."""
    for name in on_branch(repo, slug):
        for need in PACKAGES[name].get('needs', []):
            if need not in MERGED:
                print(need)


def show_id(repo, slug):
    """Print the ids of the packages with this branch."""
    for name in on_branch(repo, slug):
        print(name)


def names_package(text, name):
    """Tell if a text holds the id as a word of its own."""
    return re.search(rf'(?<![\w-]){re.escape(name)}(?![\w-])', text) is not None


def main():
    """Run the command that the arguments name."""
    command, rest = (sys.argv[1:2] or [''])[0], sys.argv[2:]
    simple = {'check': check, 'path': path, 'next': show_next,
              'open': show_open, 'audit': audit}

    if command == 'restore' and not rest:
        restore()
        return

    require_state()

    if command in simple and not rest:
        sys.exit(simple[command]())
    elif command == 'id' and len(rest) == 2:
        show_id(*rest)
    elif command == 'waits' and len(rest) == 2:
        show_waits(*rest)
    elif command == 'launched' and len(rest) == 2:
        record_start(*rest)
    elif command == 'done' and len(rest) > 1:
        record_done(rest[0], rest[1:])
    elif command == 'check-done' and len(rest) > 1:
        check_done(rest[0], rest[1:])
    elif command == 'answer' and len(rest) == 2:
        record_answer(*rest)
    else:
        print(__doc__, file=sys.stderr)
        sys.exit(2)


if __name__ == '__main__':
    main()
