import subprocess, re, sys
models = sys.argv[1:]
for d in models:
    out = []
    for v in ['5', '6']:
        t = subprocess.run(['python3', f'derive{v}.py', f'{d}/.journeys', '--raw'], capture_output=True, text=True).stdout
        c = re.search(r'TOTAL candidates (\d+) status (\{[^}]*\})', t)
        st = eval(c.group(2)); u = re.search(r'extensions (\d+), unpredicted (\d+)', t)
        out.append(f'r{v} cand {c.group(1):>4} open {st.get("open",0):>4} unpred {u.group(2):>3}/{u.group(1)}')
    t = subprocess.run(['python3', 'derive6.py', f'{d}/.journeys', '--raw'], capture_output=True, text=True).stdout
    sq = re.search(r'screen questions .*', t).group(0); re_ = re.search(r'reference errors (\d+)', t).group(1)
    print(f'{d:<20}', ' | '.join(out), '|', sq[:60], '| refs', re_)
