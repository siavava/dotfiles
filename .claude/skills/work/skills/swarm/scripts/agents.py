#!/usr/bin/env python3
"""The agents of the workflow runs of this session, from their transcripts.

usage: agents.py now                    each running agent and its last command
       agents.py said <word> [count]    the last events of an agent by label
       agents.py on <slug>              does an agent work in this worktree?
       agents.py prompt <id> <stage>    save the last brief of a package
       agents.py ended <run id>         take a finished run off the list
       agents.py ended <run id> --agent "<label>"   one agent of it is dead
       agents.py ended <run id> --stopped           the whole run was stopped

"on" ends with 0 for yes, 1 for no, and 2 when the answer is not known. A
caller that removes a folder must accept only 1.
"""
import glob
import json
import os
import sys
import time
import traceback
from datetime import datetime, timezone
from itertools import islice

sys.dont_write_bytecode = True

import config as configuration

CONFIG = configuration.load()
RUNS = os.path.join(CONFIG['state'], 'runs.txt')
ENDED = os.path.join(CONFIG['state'], 'ended.txt')
PROMPTS = os.path.join(CONFIG['state'], 'prompts')

# A run that is not in the list counts as alive for this time after its last
# event. An agent with no event for this time is shown as silent.
RECENT_SECONDS = 30 * 60

# A stop is refused while an agent wrote an event in this time.
STOP_SECONDS = 60

# The brief of an agent is in its first events.
BRIEF_EVENTS = 12


def events(path):
    """Yield the events of a transcript, without a last line cut in two."""
    with open(path) as lines:
        for line in lines:
            try:
                yield json.loads(line)
            except ValueError:
                continue


def words_of(path):
    """Return the lines of a record file, without a repeated line."""
    if not os.path.exists(path):
        return []

    with open(path) as handle:
        return list(dict.fromkeys(handle.read().splitlines()))


def folders():
    """Yield each run folder of the session, and if the run is alive."""
    root, listed = CONFIG['transcripts'], words_of(RUNS)
    missing = [run for run in listed
               if not os.path.isdir(os.path.join(root, run))]

    if missing or not root:
        raise FileNotFoundError(
            f'no transcripts of {missing[0] if missing else "this session"} '
            f'in "{root}"')

    limit = time.time() - RECENT_SECONDS

    for folder in glob.glob(os.path.join(root, 'wf_*')):
        files = glob.glob(os.path.join(folder, '*.jsonl'))
        recent = any(os.path.getmtime(file) > limit for file in files)
        yield folder, recent or os.path.basename(folder) in listed


def agents_of(folder):
    """Yield id, label and end of each agent that a run started."""
    started, closed = {}, set()
    journal = os.path.join(folder, 'journal.jsonl')
    marks = words_of(ENDED)

    for event in events(journal) if os.path.exists(journal) else []:
        if event.get('type') == 'started':
            started[event['agentId']] = event.get('label', '?')
            closed.discard(event['agentId'])
        elif event.get('type') in ('result', 'failed'):
            closed.add(event['agentId'])

    for agent, label in started.items():
        mark = f'{os.path.basename(folder)} {agent}'
        yield agent, label, agent in closed or mark in marks


def transcript_of(folder, agent):
    """Return the path of the transcript of an agent."""
    return os.path.join(folder, f'agent-{agent}.jsonl')


def running():
    """Yield the label and the transcript of each agent with no end."""
    for folder, alive in folders():
        for agent, label, ended in agents_of(folder) if alive else []:
            path = transcript_of(folder, agent)

            if not ended and os.path.exists(path):
                yield label, path


def names_worktree(path, slug):
    """Tell if the brief of an agent names the worktree of a slug."""
    with open(path) as lines:
        return any(f'{CONFIG["worktrees"]}/{slug}/' in line
                   for line in islice(lines, BRIEF_EVENTS))


def at_work(slug):
    """Return the agents that work in a worktree, and those that may do so."""
    sure, unsure = [], []

    for folder, alive in folders():
        run = os.path.basename(folder)

        for agent, label, ended in agents_of(folder):
            path = transcript_of(folder, agent)

            if ended:
                continue

            if not os.path.exists(path):
                # An agent that starts now has a journal line before its file.
                unsure += [f'{label} in {run}, with no transcript'] if alive else []
            elif names_worktree(path, slug):
                (sure if alive else unsure).append(f'{label} in {run}')

    return sure, unsure


def held_slots(slots):
    """Return the build slots that each listed run holds now."""
    held = {}

    for folder, alive in folders():
        run = os.path.basename(folder)
        names = {label.split()[-1] for _, label, ended in agents_of(folder)
                 if alive and not ended}

        if names and run in slots:
            held[run] = min(slots[run], len(names))

    return held


def parts(event):
    """Return the content parts of an event."""
    content = event.get('message', {}).get('content')
    return content if isinstance(content, list) else []


def action(part):
    """Return a tool call as one line."""
    given = part.get('input', {})
    text = (given.get('description') or given.get('command')
            or given.get('file_path') or str(given))
    return str(text).replace('\n', ' ')


def show_now():
    """Print the age and the last tool call of each running agent."""
    for label, transcript in running():
        first, last = None, ''

        for event in events(transcript):
            stamp = event.get('timestamp') or ''
            first = first or stamp

            for part in parts(event):
                if part.get('type') == 'tool_use':
                    last = f'{stamp[11:16]} {action(part)[:120]}'

        silent = int(time.time() - os.path.getmtime(transcript)) // 60
        mark = f'silent {silent} min | ' if silent * 60 >= RECENT_SECONDS else ''
        run = os.path.basename(os.path.dirname(transcript))
        print(f'{label:24} {run} {age(first):4} min | {mark}{last}')


def age(stamp):
    """Return the minutes since a time stamp."""
    if not stamp:
        return 0

    start = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
    return int((datetime.now(timezone.utc) - start).total_seconds() // 60)


def show_said(word, count):
    """Print the last events of each running agent with a word in its label."""
    for label, transcript in running():
        if word not in label:
            continue

        lines = []

        for event in events(transcript):
            stamp = (event.get('timestamp') or '')[11:16]

            for part in parts(event):
                kind = part.get('type')

                if kind == 'tool_use':
                    lines.append(f'{stamp} RUN {action(part)[:330]}')
                elif kind == 'text' and event.get('type') == 'assistant':
                    lines.append(f'{stamp} SAY {part["text"][:330]}')
                elif kind == 'tool_result':
                    lines.append(f'{stamp} GOT {str(part.get("content"))[-330:]}')

        print(f'===== {label}')
        print('\n'.join(line.replace('\n', ' ') for line in lines[-count:]))


def show_on(slug):
    """Print the agents that work in a worktree and return the exit code."""
    sure, unsure = at_work(slug)

    if unsure and not sure:
        print(f'not known: {", ".join(unsure)}. Use agents.py ended when it is dead')
        return 2

    print(', '.join(sure) or f'no agent works in {slug}')
    return 0 if sure else 1


def brief_of(transcript):
    """Return the text of the first message to an agent."""
    first = next(event for event in events(transcript)
                 if event.get('type') == 'user')
    content = first['message']['content']
    return content if isinstance(content, str) else '\n'.join(
        part.get('text', '') for part in content)


def save_prompt(name, stage):
    """Save the newest full brief of a package, and return its path or None.

    The brief of an agent that continues has no findings, so it is left out.
    """
    found = []

    for folder, _ in folders():
        for agent, label, _ in agents_of(folder):
            path = transcript_of(folder, agent)
            words = label.split()

            if words[0] == stage and words[-1] == name and os.path.exists(path):
                found.append((os.path.getmtime(path), path))

    target = os.path.join(PROMPTS, f'{name}-{stage}.txt')

    for _, path in sorted(found, reverse=True):
        text = brief_of(path)

        if not text.startswith('Continue '):
            os.makedirs(PROMPTS, exist_ok=True)

            with open(target, 'w') as handle:
                handle.write(text)

            return target

    return target if os.path.exists(target) else None


def end_run(run, how='', label=''):
    """Mark agents as ended, and take a run with no open agent off the list."""
    folder = os.path.join(CONFIG['transcripts'], run)
    known = os.path.isdir(folder)

    if run not in words_of(RUNS) and not known:
        raise LookupError(f'no run {run}')

    if not known and how != '--stopped':
        raise LookupError(f'no transcripts of {run}. If it was stopped, add --stopped')

    left = [(agent, name) for agent, name, ended in agents_of(folder) if not ended]
    chosen = [item for item in left if how == '--stopped' or item[1] == label]
    limit = time.time() - STOP_SECONDS

    for agent, name in chosen:
        path = transcript_of(folder, agent)

        if os.path.exists(path) and os.path.getmtime(path) > limit:
            raise RuntimeError(f'{name} wrote an event in the last minute')

    with open(ENDED, 'a') as handle:
        handle.write(''.join(f'{run} {agent}\n' for agent, _ in chosen))

    left = [name for item, name in left if (item, name) not in chosen]

    if left:
        print(f'{run} stays on the list. No result yet: {", ".join(left)}')
        return 0 if chosen else 1

    rest = [item for item in words_of(RUNS) if item != run]

    with open(RUNS, 'w') as handle:
        handle.write(''.join(f'{item}\n' for item in rest))

    print(f'{run} is off the list')
    return 0


def main():
    """Run the command that the arguments name."""
    command, rest = (sys.argv[1:2] or [''])[0], sys.argv[2:]

    if command == 'now' and not rest:
        show_now()
    elif command == 'said' and rest:
        show_said(rest[0], int(rest[1]) if len(rest) > 1 else 5)
    elif command == 'on' and len(rest) == 1:
        return show_on(rest[0])
    elif command == 'prompt' and len(rest) == 2:
        path = save_prompt(*rest)
        print(path or f'no brief of the stage {rest[1]} for {rest[0]}')
        return 0 if path else 1
    elif command == 'ended' and (len(rest) == 1 or rest[1:] == ['--stopped']
                                 or (len(rest) == 3 and rest[1] == '--agent')):
        return end_run(*rest)
    else:
        print(__doc__, file=sys.stderr)
        return 2

    return 0


if __name__ == '__main__':
    # An uncaught error ends Python with 1, which means "no agent" here.
    try:
        sys.exit(main())
    except Exception as error:
        if not isinstance(error, (OSError, LookupError, RuntimeError)):
            traceback.print_exc()

        print(f'agents: {error}', file=sys.stderr)
        sys.exit(2)
