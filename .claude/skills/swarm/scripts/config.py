#!/usr/bin/env python3
"""Read the configuration file of a swarm, named by SWARM_CONFIG.

usage: config.py check          check each field and path
       config.py repos          print the names of the repositories
       config.py shell [repo]   print the values as shell assignments

reference/config.md explains each field.
"""
import glob
import json
import os
import re
import shlex
import sys

FOLDERS = ('scratch', 'state', 'worktrees')
PATHS = FOLDERS + ('ledger', 'packages', 'scopes', 'operator_skill')
REPO_FIELDS = ('gh', 'clone', 'ci_wait_minutes', 'gates')
TEXTS = ('context', 'standard', 'machine', 'never')
REPO_TEXTS = ('gates', 'prepare', 'clean')

# The squash subject of the operator skill has at most 72 characters.
TITLE_LIMIT = 72

# A body that asks to wait. The scripts first remove * _ and ` and make each
# apostrophe straight. The match ignores case.
HOLD = (r"(do not|don't|must not|should not|not to|cannot|can't) (yet )?"
        r"(be )?merged?\b|not ready to (merge|be merged)|"
        r"merge (it |this )?(only )?(after|with|together)\b|"
        r"(must|should|has to|needs to|to) wait\b|\bwaits? (for|until)\b|"
        r"\bhold (this|the|it|until|off)\b|\bblocked (by|on)\b")

# A body tells what the change does, not who asked for it.
NARRATION = (r"(owner|user) (asked|wanted|approved|requested)|"
             r"approved by|follow-up from|per the brief|turned it down|"
             r"claude code")

DEFAULTS = {
    'operator_skill': '~/.claude/skills/operator',
    'transcripts': 'auto',
    'disk_path': '/',
    'min_free_gib': 25,
    'heavy_slots': 4,
    'model': 'opus',
    'max_columns': 100,
    'title_max': TITLE_LIMIT,
    'title_form': '(type): a lowercase clause',
    'title_re': r'^\([a-z]+\): [a-z0-9]',
    'sections': ['Why', 'What', 'Verification'],
    'merge_prefix': '',
    'generated_commit': 'git alt commit',
    'hold_re': HOLD,
    'narration_re': NARRATION,
    'attribution_re': (r'co-authored-by: claude|generated with|'
                       r'noreply@anthropic'),
    'clean_ignored': ['node_modules', 'target', 'dist', 'build', 'coverage',
                      '.nuxt', '.output', '.next', '.turbo', '.cache',
                      '.venv', '__pycache__', '.DS_Store'],
    **{key: '' for key in TEXTS},
}

REPO_DEFAULTS = {
    'base': 'main',
    'min_checks': 0,
    'no_ci': False,
    'push': 'ask',
    'merge': 'ask',
    'word': '',
    'heavy': False,
    'level_clone': False,
    'pin_worktree': False,
    'prepare': '',
    'clean': '',
}


def fail(text):
    """Print an error and end with exit code 2."""
    print(f'config: {text}', file=sys.stderr)
    sys.exit(2)


def joined(value):
    """Return a text that the file can hold as a list of lines."""
    return ' '.join(value) if isinstance(value, list) else value


def safe_path(name, value):
    """Return an absolute path, or stop when a script must not use it."""
    path = os.path.expanduser(value).rstrip('/')

    if not path.startswith('/') or path.count('/') < 2:
        fail(f'"{name}" is not an absolute path below a folder')

    if '..' in path.split('/'):
        fail(f'"{name}" holds ".."')

    return path


def holds(parent, child):
    """Tell if a folder is another one or contains it."""
    parent, child = (os.path.realpath(item).lower() for item in (parent, child))
    return child == parent or child.startswith(parent.rstrip('/') + '/')


def session_transcripts():
    """Return the transcript folder of this session, or an empty text."""
    session = os.environ.get('CLAUDE_CODE_SESSION_ID')
    home = os.environ.get('CLAUDE_CONFIG_DIR') or os.path.expanduser('~/.claude')
    found = glob.glob(f'{home}/projects/*/{session}') if session else []
    return f'{found[0]}/subagents/workflows' if len(found) == 1 else ''


def load():
    """Return the configuration with the defaults and absolute paths."""
    path = os.environ.get('SWARM_CONFIG')

    if not path:
        fail('set SWARM_CONFIG to the path of swarm.json')

    try:
        with open(path) as handle:
            config = {**DEFAULTS, **json.load(handle)}
    except (OSError, ValueError) as error:
        fail(f'{path}: {error}')

    for key in PATHS + ('project',):
        if key not in config:
            fail(f'{path}: no field "{key}"')

    for key in PATHS:
        config[key] = safe_path(key, config[key])

    if config['transcripts'] == 'auto':
        config['transcripts'] = session_transcripts()
    else:
        config['transcripts'] = safe_path('transcripts', config['transcripts'])

    for key in TEXTS:
        config[key] = joined(config[key])

    if not config.get('repos'):
        fail(f'{path}: no repository in "repos"')

    if not 0 < config['title_max'] <= TITLE_LIMIT:
        fail(f'"title_max" is over {TITLE_LIMIT}')

    for name, repo in config['repos'].items():
        config['repos'][name] = load_repo(name, repo)

    refuse_wide_folders(config)
    return config


def load_repo(name, repo):
    """Return the entry of one repository with its defaults."""
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', name):
        fail(f'the repository name "{name}" has a character that is not safe')

    missing = [key for key in REPO_FIELDS if key not in repo]

    if missing:
        fail(f'repository "{name}" has no {", ".join(missing)}')

    entry = {**REPO_DEFAULTS, **repo}
    entry['clone'] = safe_path(f'{name}.clone', entry['clone'])

    for key in REPO_TEXTS:
        entry[key] = joined(entry[key])

    checks = entry['min_checks']

    if type(checks) is not int or (checks < 1 and not entry['no_ci']):
        fail(f'"{name}": min_checks is not 1 or more, and no_ci is not true')

    if entry['push'] not in ('ask', 'yes') or entry['merge'] not in ('ask', 'green'):
        fail(f'"{name}": push is "ask" or "yes", and merge is "ask" or "green"')

    if (entry['push'], entry['merge']) != ('ask', 'ask') and not entry['word']:
        fail(f'"{name}": "word" must hold the user\'s own words with the date')

    return entry


def refuse_wide_folders(config):
    """Stop when a folder that the scripts clean holds a home or a clone."""
    clones = [repo['clone'] for repo in config['repos'].values()]

    for key in FOLDERS:
        for inner in [os.path.expanduser('~'), *clones]:
            if holds(config[key], inner):
                fail(f'"{key}" holds {inner}')


def path_faults(config):
    """Return each path that does not exist or is in the wrong place."""
    wrong = []

    for key in ('packages', 'scopes', 'worktrees', 'ledger', 'operator_skill'):
        if not os.path.exists(config[key]):
            wrong.append(f'"{key}": {config[key]} does not exist')

    if holds(config['scratch'], config['state']):
        wrong.append('"state" is in the scratch folder, which a reboot can clear')

    # The two last folders appear with the first agent of a session.
    session = os.path.dirname(os.path.dirname(config['transcripts']))

    if not config['transcripts'].endswith('/subagents/workflows'):
        wrong.append('"transcripts" does not end with /subagents/workflows')
    elif not os.path.isdir(session):
        wrong.append(f'"transcripts": no session folder {session}')

    for name, repo in config['repos'].items():
        if not os.path.exists(os.path.join(repo['clone'], '.git')):
            wrong.append(f'"{name}": {repo["clone"]} is not a git checkout')

    return wrong


def secret_faults(config):
    """Return each prompt text that holds an address with a password."""
    texts = {key: config[key] for key in TEXTS}

    for name, repo in config['repos'].items():
        texts.update({f'{name}.{key}': repo[key] for key in REPO_TEXTS})

    return [f'"{key}" holds an address with a password. Name the variable'
            for key, text in texts.items()
            if re.search(r'://[^\s/:@]*:[^\s/@]+@', text)]


def check(config):
    """Print each fault and return the exit code."""
    wrong = path_faults(config) + secret_faults(config)
    print('\n'.join(wrong + [
        f'{len(config["repos"])} repositories, {len(wrong)} faults']))
    return 1 if wrong else 0


def shell(config, name):
    """Print assignments that a script can evaluate."""
    values = {
        'SCRATCH': config['scratch'],
        'STATE': config['state'],
        'WORKTREES': config['worktrees'],
        'LEDGER': config['ledger'],
        'DISK_PATH': config['disk_path'],
        'MIN_FREE_GIB': config['min_free_gib'],
        'MAX_COLUMNS': config['max_columns'],
        'TITLE_MAX': config['title_max'],
        'TITLE_RE': config['title_re'],
        'SECTIONS': ' '.join(config['sections']),
        'HOLD_RE': config['hold_re'],
        'NARRATION_RE': config['narration_re'],
        'ATTRIBUTION_RE': config['attribution_re'],
        'CLEAN_IGNORED': ' '.join(config['clean_ignored']),
        'MERGE_PREFIX': config['merge_prefix'],
        'REPOS': ' '.join(config['repos']),
    }

    if name:
        if name not in config['repos']:
            fail(f'no repository "{name}" in the configuration')

        repo = config['repos'][name]
        values.update({
            'REPO_GH': repo['gh'],
            'REPO_CLONE': repo['clone'],
            'REPO_BASE': repo['base'],
            'REPO_MIN_CHECKS': repo['min_checks'],
            'REPO_MERGE': repo['merge'],
            'REPO_LEVEL': int(repo['level_clone']),
            'REPO_PIN_WORKTREE': int(repo['pin_worktree']),
        })

    for key, value in values.items():
        print(f'{key}={shlex.quote(str(value))}')


def main():
    """Run the command that the arguments name."""
    command = sys.argv[1] if len(sys.argv) > 1 else ''

    if command == 'check':
        sys.exit(check(load()))
    elif command == 'repos':
        print('\n'.join(load()['repos']))
    elif command == 'shell':
        shell(load(), sys.argv[2] if len(sys.argv) > 2 else '')
    else:
        fail('usage: config.py check | repos | shell [repo]')


if __name__ == '__main__':
    main()
