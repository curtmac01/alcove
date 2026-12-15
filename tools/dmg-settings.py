# Layout of Alcove.dmg for dmgbuild (https://github.com/dmgbuild/dmgbuild): Alcove on the left,
# Applications on the right, with an arrow between them. Run by .github/workflows/mac-release.yml.
import os.path

app = defines['app']  # noqa: F821 (dmgbuild passes this in)
files = [app]
symlinks = {'Applications': '/Applications'}
icon_locations = {os.path.basename(app): (150, 175), 'Applications': (450, 175)}
background = 'builtin-arrow'
window_rect = ((200, 160), (600, 380))
default_view = 'icon-view'
show_status_bar = False
show_tab_view = False
show_toolbar = False
show_pathbar = False
show_sidebar = False
icon_size = 112
text_size = 13
format = 'UDZO'
