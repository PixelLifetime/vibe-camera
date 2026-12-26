"""Render songs/*.py to public/music (loop, sting, react) and merge them into songs.json.
  python3 build.py               every song, two processes
  python3 build.py count neon    only these
  python3 build.py --shots count only sting and react (quick)
Also saves stem statistics for check.py to /home/user/vibe-test/music/<id>.stems.json"""
import glob, importlib, json, multiprocessing as mp, os, sys, time, traceback
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def build(job):
    id, shots_only = job
    import kit, check
    t0 = time.time()
    try:
        mod = importlib.import_module('songs.' + id)
        path = os.path.join(kit.OUT, 'songs.json')
        if shots_only:
            info = json.load(open(path))[id]
        else:
            song, keep = mod.loop(), {}
            assert song.id == id, f'songs/{id}.py builds a song called {song.id}'
            x, info = kit.save_loop(song, keep=keep)
            os.makedirs(check.PNG, exist_ok=True)
            json.dump(check.stem_stats(keep), open(os.path.join(check.PNG, id + '.stems.json'), 'w'))
            info['_gr'] = song.gr
        for kind in ('sting', 'react'):
            info[kind] = kit.save_shot(getattr(mod, kind)(), kind)[1]
        gr = info.pop('_gr', None)
        kit.update_json(id, info)
        return f'{id}: ok in {time.time() - t0:.0f} s' + (f', limiter peak reduction {gr:.1f} dB' if gr is not None else '')
    except Exception:
        return f'{id}: FAILED\n{traceback.format_exc()}'


if __name__ == '__main__':
    a = sys.argv[1:]
    shots = '--shots' in a
    ids = [i for i in a if not i.startswith('-')] or sorted(os.path.basename(p)[:-3] for p in glob.glob(os.path.join(HERE, 'songs', '*.py')) if not p.endswith('__init__.py'))
    if len(ids) == 1:
        res = [build((ids[0], shots))]
    else:
        with mp.get_context('spawn').Pool(2, maxtasksperchild=1) as pool:
            res = []
            for r in pool.imap_unordered(build, [(i, shots) for i in ids]):
                print(r, flush=True)
                res.append(r)
    if len(ids) == 1:
        print(res[0])
    sys.exit(any('FAILED' in r for r in res))
