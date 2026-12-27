#!/usr/bin/env python3
"""Write a workflow script for a list of packages from template/swarm.js.

usage: make-run.py [option ...] <out.js> <id>[:build|:review|:close][:light] ...

A package must have each of its waits merged, and no agent may work in its
worktree. The stages continue the work of a stopped agent: "build" in the
middle of the scope, "review" when the build is done, and "close" when the
findings exist.
  --slots <n>       build slots of this run (default: those that are free)
  --stacked         the packages stand on the branch of the one open package
                    that they wait for. Their closers do not push
  --word "<text>"   the user's words that allow the push of these packages,
                    for a repository with "push": "ask"
  --no-brief        start "close" also when the brief with the findings is
                    lost. The closer then does both reviews itself
"""
import argparse
import json
import os
import re
import shutil
import sys

sys.dont_write_bytecode = True

import agents
import config as configuration
import plan

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(HERE, '..', 'template', 'swarm.js')
BLOCK = re.compile(r'(// CONFIG:BEGIN\n).*?(// CONFIG:END)', re.DOTALL)
STAGES = ('build', 'review', 'close')
CONFIG = plan.CONFIG


def package_below(name, waits):
    """Return the slug of the one open package that this one stands on."""
    if len(waits) != 1 or plan.is_gate(waits[0]):
        configuration.fail(f'{name} is not stacked on one package. It waits '
                           f'for {", ".join(waits) or "nothing"}')

    below = plan.PACKAGES[waits[0]]

    if below['repo'] != plan.PACKAGES[name]['repo']:
        configuration.fail(f'{waits[0]} is in another repository than {name}')

    return below['slug']


def check_worktree(name, package):
    """Stop when there is no worktree, or when an agent can be at work."""
    folder = os.path.join(CONFIG['worktrees'], package['slug'], package['repo'])

    if not os.path.exists(os.path.join(folder, '.git')):
        configuration.fail(f'{name} has no worktree at {folder}')

    try:
        sure, unsure = agents.at_work(package['slug'])
    except OSError as error:
        configuration.fail(f'the agents are not known: {error}')

    if sure or unsure:
        configuration.fail(f'{name}: an agent has this worktree: '
                           f'{", ".join(sure + unsure)}. When it is dead, use '
                           'agents.py ended')


def read_package(argument, options):
    """Return the entry of one argument, or stop with the reason."""
    name, *words = argument.split(':')
    unknown = [item for item in words if item not in STAGES + ('light',)]

    if name not in plan.PACKAGES or unknown:
        configuration.fail(f'"{argument}" is not a package with valid options')

    package = plan.PACKAGES[name]
    waits = [need for need in package.get('needs', []) if need not in plan.MERGED]
    below = package_below(name, waits) if options.stacked else ''

    if name in plan.MERGED:
        configuration.fail(f'{name} is merged as {plan.MERGED[name]}')

    if waits and not below:
        configuration.fail(f'{name} waits for {", ".join(waits)}')

    if not os.path.exists(os.path.join(CONFIG['scopes'], f'{name}.txt')):
        configuration.fail(f'{name} has no scope file')

    check_worktree(name, package)
    stage = next((item for item in words if item in STAGES), 'fresh')

    if stage == 'fresh' and name in plan.LAUNCHED:
        configuration.fail(f'{name} was launched: give the stage build, review '
                           'or close')

    if package.get('kind') == 'solo' and stage in ('review', 'close'):
        configuration.fail(f'{name} is solo, so it has only the stage build')

    brief = agents.save_prompt(name, 'close') if stage == 'close' else None

    if stage == 'close' and not brief and not options.no_brief:
        configuration.fail(f'{name}: no brief with the findings. Use '
                           f'{name}:review, or --no-brief')

    allowed = CONFIG['repos'][package['repo']]['push'] == 'yes' or options.word

    return {
        'id': name,
        'slug': package['slug'],
        'repo': package['repo'],
        'kind': package.get('kind', 'feature'),
        'stage': stage,
        'light': 'light' in words or package.get('light', False),
        'below': below,
        'push': bool(allowed),
        'brief': brief or '',
    }


def choose_slots(packages, wanted):
    """Return the build slots of this run, from those that are free."""
    heavy = [package for package in packages
             if CONFIG['repos'][package['repo']]['heavy']]

    if not heavy:
        return 0

    held = agents.held_slots(plan.STATE_NOW.get('slots', {}))
    text = ', '.join(f'{run} {count}' for run, count in held.items()) or 'none'
    free = CONFIG['heavy_slots'] - sum(held.values())
    slots = wanted or min(len(heavy), free)
    print(f'slots: {CONFIG["heavy_slots"]} in all, held: {text}')

    if slots < 1 or slots > free:
        configuration.fail(f'{max(free, 0)} slots are free')

    return slots


def block(packages, slots):
    """Return the configuration block of a run."""
    used = {package['repo'] for package in packages}

    return {
        'project': CONFIG['project'],
        'worktrees': CONFIG['worktrees'],
        'scratch': CONFIG['scratch'],
        'messages': os.path.join(CONFIG['state'], 'msgs'),
        'scopes': CONFIG['scopes'],
        'operatorSkill': CONFIG['operator_skill'],
        'tools': HERE,
        'configFile': os.path.abspath(os.environ['SWARM_CONFIG']),
        'context': CONFIG['context'],
        'standard': CONFIG['standard'],
        'machine': CONFIG['machine'],
        'never': CONFIG['never'],
        'attribution': CONFIG['attribution_re'],
        'diskPath': CONFIG['disk_path'],
        'minFreeGib': CONFIG['min_free_gib'],
        'maxColumns': CONFIG['max_columns'],
        'titleForm': CONFIG['title_form'],
        'titleMax': CONFIG['title_max'],
        'generatedCommit': CONFIG['generated_commit'],
        'heavySlots': slots,
        'model': CONFIG['model'],
        'repos': {name: {
            'gh': repo['gh'],
            'base': repo['base'],
            'wait': repo['ci_wait_minutes'],
            'heavy': repo['heavy'],
            'noCi': repo['no_ci'],
            'prepare': repo['prepare'],
            'gates': repo['gates'],
            'clean': repo['clean'],
        } for name, repo in CONFIG['repos'].items() if name in used},
        'packages': packages,
    }


def read_arguments():
    """Return the options of the command line."""
    parser = argparse.ArgumentParser(usage=__doc__, add_help=False)
    parser.add_argument('--slots', type=int, default=0)
    parser.add_argument('--stacked', action='store_true')
    parser.add_argument('--word', default='')
    parser.add_argument('--no-brief', action='store_true')
    parser.add_argument('target')
    parser.add_argument('names', nargs='+')
    return parser.parse_args()


def main():
    """Write the run file."""
    options = read_arguments()
    plan.require_state()
    free = shutil.disk_usage(CONFIG['disk_path']).free // 2 ** 30

    if free < CONFIG['min_free_gib']:
        configuration.fail(f'{free} GiB free, the floor is {CONFIG["min_free_gib"]}')

    packages = [read_package(name, options) for name in options.names]
    ids = [package['id'] for package in packages]

    if len(set(ids)) != len(ids):
        configuration.fail('a package is in the list two times')

    # Work that is near its end goes first, so that it frees a slot.
    order = {'close': 0, 'review': 1, 'build': 2, 'fresh': 3}
    packages.sort(key=lambda package: order[package['stage']])

    slots = choose_slots(packages, options.slots)
    text = json.dumps(block(packages, slots), indent=2, ensure_ascii=False)

    with open(TEMPLATE) as handle:
        source, count = BLOCK.subn(
            lambda match: f'{match[1]}const CONFIG = {text}\n{match[2]}',
            handle.read())

    if count != 1:
        configuration.fail('the template has no CONFIG block')

    with open(options.target, 'w') as handle:
        handle.write(source)

    if options.word:
        plan.write_ledger(f'push allowed for {" ".join(ids)}. '
                          f'The user: "{options.word}"')

    kept = [package['id'] for package in packages if not package['push']]
    names = ' '.join(package['id'] for package in packages)
    print(f'{options.target}: {names}, {slots} slots, {free} GiB free')

    if kept:
        print(f'no push without the word of the user: {" ".join(kept)}')

    print(f'After the start: plan.py launched <wf_ id> {options.target}')


if __name__ == '__main__':
    main()
