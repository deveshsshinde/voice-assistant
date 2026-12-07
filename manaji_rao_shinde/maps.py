# Draws the two route maps used by build.py (scenes 06 and 08). Labels added in Marathi with PIL.
import geopandas as gpd, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from PIL import Image, ImageDraw, ImageFont

OUT = "/tmp/claude-0/s/679126140397/scratchpad/img/"
FONT = "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf"
world = gpd.read_file(gpd.datasets.get_path("naturalearth_lowres"))
SEA, LAND, EDGE, ROUTE = "#1b2a35", "#c9b48a", "#7a6648", "#b3261e"

TIGRIS = [(43.13,36.34),(43.25,35.5),(43.43,35.2),(43.68,34.6),(43.87,34.2),(44.36,33.31),(45.0,32.9),(45.82,32.5),(47.15,31.84),(47.43,31.0),(47.8,30.5),(48.47,29.97)]
EUPHR = [(41.1,34.4),(42.82,33.64),(43.3,33.42),(43.78,33.35),(44.29,32.78),(44.42,32.48),(45.28,31.31),(46.26,31.05),(47.0,31.0),(47.43,31.0)]
LZAB = [(44.6,36.1),(44.0,35.7),(43.43,35.2)]

def render(ext, name, rivers, route, places, size=(1920,1080)):
    fig = plt.figure(figsize=(size[0]/100, size[1]/100), dpi=100)
    ax = fig.add_axes([0,0,1,1]); ax.set_facecolor(SEA); fig.patch.set_facecolor(SEA)
    world.plot(ax=ax, color=LAND, edgecolor=EDGE, linewidth=1.2)
    if rivers:
        for r in (TIGRIS, EUPHR, LZAB):
            ax.plot(*zip(*r), color="#3d6f8f", lw=4, solid_capstyle="round")
    for seg, style in route:
        ax.plot(*zip(*seg), color=ROUTE, lw=5, ls=style, solid_capstyle="round")
    for (lon, lat), _, _ in places:
        ax.plot(lon, lat, "o", ms=16, mfc="#fff4d6", mec=ROUTE, mew=4)
    ax.set_xlim(ext[0], ext[1]); ax.set_ylim(ext[2], ext[3]); ax.set_aspect("auto"); ax.axis("off")
    fig.savefig(OUT+name, dpi=100); plt.close(fig)
    im = Image.open(OUT+name).convert("RGB"); d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 44)
    def xy(lon, lat):
        return ((lon-ext[0])/(ext[1]-ext[0])*size[0], (1-(lat-ext[2])/(ext[3]-ext[2]))*size[1])
    for (lon, lat), label, (dx, dy) in places:
        x, y = xy(lon, lat)
        d.text((x+dx, y+dy), label, font=f, fill="#fff4d6", stroke_width=5, stroke_fill="#1b1209", anchor="lm" if dx >= 0 else "rm")
    im.save(OUT+name)

# Scene 06: India -> Mesopotamia overview (roughly equal-area-ish crop)
render((30, 94, 2, 44), "map_route.png", False,
   [([(90.4,23.8),(80,28),(73.73,32.94)], "-"), ([(73.73,32.94),(70.6,32.99)], "-"),
    ([(73.73,32.94),(67.5,25.5),(62,22),(57,24.5),(53,26.5),(50,28.8),(47.8,30.5)], "--"),
    ([(47.8,30.5),(46.26,31.05)], "-")],
   [((90.4,23.8),"ढाका (एप्रिल १९१४)",(-26,-50)), ((73.73,32.94),"झेलम",(26,-40)), ((70.6,32.99),"बन्नू",(-26,0)),
    ((47.8,30.5),"बसरा",(26,40)), ((46.26,31.05),"नासिरिया (जाने. १९१६)",(-26,-46))])

# Scene 08: Tigris advance to Sharqat
render((39.0, 51.0, 28.0, 38.8), "map_sharqat.png", True,
   [([(44.36,33.31),(43.87,34.2),(43.68,34.6),(43.43,35.2),(43.25,35.5)], "-")],
   [((47.8,30.5),"बसरा",(26,0)), ((46.26,31.05),"नासिरिया",(-26,30)), ((44.36,33.31),"बगदाद (२३ ऑक्टो. १९१८)",(26,10)),
    ((43.43,35.2),"छोटी झाब नदी",(26,0)), ((43.25,35.5),"शरकत (२९–३० ऑक्टो.)",(26,-40)), ((43.13,36.34),"मोसूल",(26,-10))])
print("ok")
