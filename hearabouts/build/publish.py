"""Copy the source into a fresh worktree of the site.  Usage: publish.py <worktree> [--stations]
The weekly recheck edits the station list on the site, so that copy wins unless --stations says build.py has just made a new one."""
import shutil, sys
from pathlib import Path
SRC, W = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
D = W / 'hearabouts'
LIVE = ('data/stations.json', 'build/misses.json')
for f in LIVE:
    if '--stations' in sys.argv:
        shutil.copy(SRC / f, D / f) if (SRC / f).exists() else (D / f).unlink(missing_ok=True)
    elif (D / f).exists():
        shutil.copy(D / f, SRC / f)
for f in ('index.html', 'build/banned.txt', 'build/allowed.txt', 'build/known.txt', 'build/centroids.json', 'build/checked.json', 'build/heard.json', 'build/ad-check.yml', 'style.css', 'game.js', 'ball.js', 'favicon.svg', 'og-card-2.jpg', 'og-card.jpg', 'og-card.png'):  # old card names stay: Facebook keeps a page's first card address
    shutil.copy(SRC / f, D / f)
for d in ('data', 'fonts', 'flags'):
    shutil.copytree(SRC / d, D / d, dirs_exist_ok=True)
for f in (SRC / 'build').glob('*.py'):
    shutil.copy(f, D / 'build' / f.name)
