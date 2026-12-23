"""16x16 pixel UI icons and tier crests for the menus, drawn here in code in the same style as the item sprites:
light from the top left, 3 to 5 tones, a dark outline added around every shape. Nothing is copied from Mojang's files.

Hand-drawn shapes are ASCII grids (one letter per pixel, '.' is empty). Round shapes (target, clock, gear, search) are
drawn from simple formulas so they stay perfectly round.
"""
import math
import numpy as np

PAL = {
    'W': 'f4f7fb', 'w': 'c9d1dd', 'g': '8e98a8', 'G': '5a6474', 'k': '2a303c',
    'Y': 'fff1a8', 'y': 'f7cf4a', 'O': 'd9a222', 'o': 'a8700f', 'z': '5a3a06',
    'B': 'b9d6ff', 'b': '6ea3ff', 'u': '4c8dff', 'U': '2c5bb3', 'n': '18336e',
    'L': 'd6ff9a', 'l': '9be15d', 'v': '5fae2e', 'V': '2f6614',
    'R': 'ff9a8f', 'r': 'ff5a5f', 'm': 'c7343a', 'M': '6e1418',
    'S': 'f0c39a', 's': 'd79b6c', 'T': '9c5f36', 'H': '6b4423', 'h': '3e2614',
    'C': 'a8fff0', 'c': '4fe6cf', 'd': '2bc4ad', 'D': '106f62',
    'F': 'fff1a0', 'f': 'ffb23d', 'e': 'f06b1f', 'E': '9c2e0c',
    'P': 'f3c6ff', 'p': 'd36bff', 'q': '9a35d6', 'Q': '561d80',
    'A': 'c08f58', 'a': '9c6f41', 'x': '583a1f',
}
OUTLINE = '0b101b'


def hx(h):
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def from_grid(rows):
    assert len(rows) == 16, len(rows)
    img = np.zeros((16, 16, 4), np.uint8)
    for r, line in enumerate(rows):
        assert len(line) == 16, (r, line, len(line))
        for c, ch in enumerate(line):
            if ch != '.':
                img[r, c, :3] = hx(PAL[ch])
                img[r, c, 3] = 255
    return img


def outline(img, color=OUTLINE):
    a = img[..., 3] > 0
    out = img.copy()
    for r in range(img.shape[0]):
        for c in range(img.shape[1]):
            if a[r, c]:
                continue
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                rr, cc = r + dr, c + dc
                if 0 <= rr < img.shape[0] and 0 <= cc < img.shape[1] and a[rr, cc]:
                    out[r, c, :3] = hx(color)
                    out[r, c, 3] = 255
                    break
    return out


def shaded_disc(img, cx, cy, rad, tones, hole=0.0, keep=None):
    """Fill a disc (or ring) with tones lit from the top left: tones[0] lightest .. tones[-1] darkest."""
    for r in range(16):
        for c in range(16):
            x, y = c + 0.5 - cx, r + 0.5 - cy
            d = math.hypot(x, y)
            if d <= rad and d >= hole and (keep is None or keep(x, y, d)):
                light = (-x - y) / (rad * 1.42)          # +1 at the top left, -1 at the bottom right
                k = int(np.clip(round((1 - light) / 2 * (len(tones) - 1)), 0, len(tones) - 1))
                img[r, c, :3] = hx(PAL[tones[k]])
                img[r, c, 3] = 255
    return img


def put(img, c, r, ch):
    if 0 <= c < 16 and 0 <= r < 16:
        img[r, c, :3] = hx(PAL[ch])
        img[r, c, 3] = 255


def line(img, x0, y0, x1, y1, ch, w=1):
    n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
    for i in range(n + 1):
        t = i / n
        x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        for dx in range(w):
            for dy in range(w):
                put(img, int(round(x)) + dx, int(round(y)) + dy, ch)


def blank():
    return np.zeros((16, 16, 4), np.uint8)


# ------------------------------------------------------------------ hand-drawn grids
G = {}
G['bed'] = [
    '................',
    '................',
    '..aa............',
    '..AaW...........',
    '..AaWWw.........',
    '..AaWWwrrrrrr...',
    '..Aawwwrrrrrrm..',
    '..Aarrrrrrrrrm..',
    '..Aammmmmmmmmm..',
    '..AAAAAAAAAAAa..',
    '..aaaaaaaaaaax..',
    '..ax........ax..',
    '..ax........ax..',
    '................',
    '................',
    '................',
]
G['iron'] = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....WWWWWWw....',
    '....WWwwwwww....',
    '...WWwwwwwwgg...',
    '...WwwwwwwggG...',
    '..WWwwwwwwggG...',
    '..WwwwwwwgggG...',
    '..ggggggggGG....',
    '..GGGGGGGGG.....',
    '................',
    '................',
    '................',
]
G['gold'] = [
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....YYYYYYy....',
    '....YYyyyyyy....',
    '...YYyyyyyyOO...',
    '...YyyyyyyOOo...',
    '..YYyyyyyyOOo...',
    '..YyyyyyyOOOo...',
    '..OOOOOOOOoo....',
    '..ooooooooo.....',
    '................',
    '................',
    '................',
]
G['gem'] = [
    '................',
    '................',
    '................',
    '....CCCCcccc....',
    '...CWCCCccccd...',
    '..CWCCCccccddd..',
    '..CCCCCccccddd..',
    '..dddcccccdDDD..',
    '...dddccccdDD...',
    '....dddccdDD....',
    '.....dddcDD.....',
    '......ddDD......',
    '.......dD.......',
    '................',
    '................',
    '................',
]
G['trap'] = [
    '................',
    '................',
    '..W..W..W..W....',
    '..w..w..w..w.W..',
    '..g.wg.wg.wg.w..',
    '..gwgg.gg.gg.g..',
    '.kkkkkkkkkkkkkk.',
    '.kGGGGGGGGGGGGk.',
    '.kGgggrrrrgggGk.',
    '.kGgggrRrrgggGk.',
    '.kGGGGGGGGGGGGk.',
    '.kkkkkkkkkkkkkk.',
    '................',
    '................',
    '................',
    '................',
]
G['bridge'] = [
    '................',
    '................',
    '................',
    '...........W....',
    '...........WW...',
    '.....WWWWWWWWW..',
    '...........WW...',
    '...........W....',
    '................',
    'AAAAaAAAa.uUu...',
    'AAAAaAAAa.U.U...',
    'aaaaxaaax.uUu...',
    'AAAxAAAAx.......',
    'aaaxaaaax.......',
    '................',
    '................',
]
G['pad'] = [
    '................',
    '.......ff.......',
    '......ffff......',
    '.....ffFFff.....',
    '....fff..fff....',
    '................',
    '.......ff.......',
    '......ffff......',
    '.....ff..ff.....',
    '................',
    '..GGGGGGGGGGGG..',
    '.GffffffffffffG.',
    '.GeeeeeeeeeeeeG.',
    '..kkkkkkkkkkkk..',
    '................',
    '................',
]
G['coin'] = [
    '................',
    '................',
    '.....yyyyyy.....',
    '....yYYyyyyy....',
    '...yYYyyyyyyO...',
    '...yYyyyyyyyO...',
    '...yyyyOOyyyO...',
    '...yyyOYyoyyO...',
    '...yyyOyyoyyO...',
    '...yyyyooyyyO...',
    '...yyyyyyyyyO...',
    '...yyyyyyyyOo...',
    '....OyyyyyOo....',
    '.....OOOOoo.....',
    '................',
    '................',
]
G['xp'] = [
    '................',
    '................',
    '................',
    '.....llllll.....',
    '....lLLLllll....',
    '...lLLWLllllv...',
    '...lLLllllllv...',
    '...lLllllllvv...',
    '...lllllllvvv...',
    '...llllllvvvV...',
    '....lllvvvvV....',
    '.....vvvvVV.....',
    '................',
    '................',
    '................',
    '................',
]
G['heart'] = [
    '................',
    '................',
    '................',
    '...rrr....rrr...',
    '..rRRrr..rrrrm..',
    '.rRWRrrrrrrrrrm.',
    '.rRRrrrrrrrrrrm.',
    '.rrrrrrrrrrrrmm.',
    '..rrrrrrrrrrmm..',
    '...rrrrrrrrmm...',
    '....rrrrrrmm....',
    '.....rrrrmm.....',
    '......rmmm......',
    '.......mm.......',
    '................',
    '................',
]
G['fire'] = [
    '................',
    '.......f........',
    '......ff........',
    '......ffe.......',
    '.....fffe...f...',
    '.....ffffe..fe..',
    '....fffFffe.ffe.',
    '...ffffFFffefffe',
    '...fffFFFffffffe',
    '..efffFFFFfffffe',
    '..effFFWWFFfffe.',
    '..eeffFWWFfffee.',
    '...eefFFFFffee..',
    '....eeffffeeE...',
    '......EEEEE.....',
    '................',
]
G['bell'] = [
    '................',
    '.......yy.......',
    '......yYYy......',
    '.....yYYyyO.....',
    '....yYYyyyyO....',
    '....yYyyyyyO....',
    '....yYyyyyyO....',
    '....yyyyyyyO....',
    '...yYyyyyyyyO...',
    '...yyyyyyyyyO...',
    '..yyyyyyyyyyyO..',
    '..OOOOOOOOOOOo..',
    '.......oo.......',
    '................',
    '................',
    '................',
]
G['bolt'] = [
    '................',
    '.........yyyy...',
    '........yYYO....',
    '.......yYYO.....',
    '......yYYO......',
    '.....yYYyyyyy...',
    '....yYYYYYYyO...',
    '....OOOOyYYO....',
    '.......yYYO.....',
    '......yYYO......',
    '.....yYYO.......',
    '....yYO.........',
    '...yO...........',
    '................',
    '................',
    '................',
]
G['chest'] = [
    '................',
    '................',
    '................',
    '..xxxxxxxxxxxx..',
    '..xAAAAAAAAAax..',
    '..xAaaaaaaaaax..',
    '..xaaaaaaaaaax..',
    '..xxxxxwwxxxxx..',
    '..xAAAAgGAAAax..',
    '..xAaaagGaaaax..',
    '..xaaaaaaaaaax..',
    '..xaaaaaaaaaax..',
    '..xaaaaaaaaaax..',
    '..xxxxxxxxxxxx..',
    '................',
    '................',
]
G['star'] = [
    '................',
    '.......yy.......',
    '.......yy.......',
    '......yYYy......',
    '......yYyy......',
    '.yyyyyYYyyyyyyO.',
    '..yYYYYyyyyyyO..',
    '...yYYyyyyyyO...',
    '....yYyyyyyO....',
    '....yyyyyyyO....',
    '...yyyyOOyyyO...',
    '...yyyO..Oyyo...',
    '..yyO......Oyo..',
    '..yO........Oo..',
    '................',
    '................',
]
G['lock'] = [
    '................',
    '................',
    '.....gggggg.....',
    '....gG....Gg....',
    '....g......g....',
    '....g......g....',
    '...yyyyyyyyyy...',
    '...yYYYYYYYYO...',
    '...yYyyyyyyyO...',
    '...yyyyooyyyO...',
    '...yyyyooyyyO...',
    '...yyyyyyyyyO...',
    '...OOOOOOOOOo...',
    '................',
    '................',
    '................',
]
G['trophy'] = [
    '................',
    '...YYYyyyyyyO...',
    '.OOYYyyyyyyyOOo.',
    'O..YYyyyyyyyO..o',
    'O..YyyyyyyyyO..o',
    '.O.YyyyyyyyyO.o.',
    '..OOyyyyyyyyOo..',
    '....yyyyyyyO....',
    '.....yyyyyO.....',
    '......yyOo......',
    '.......yO.......',
    '.......yO.......',
    '.....yyyyyO.....',
    '....OOOOOOOo....',
    '....oooooooo....',
    '................',
]
G['tunic'] = [
    '................',
    '................',
    '...uuu....uuu...',
    '..ubbuu..uuuuU..',
    '.ubbbuuuuuuuuuU.',
    '.ubbuuuuuuuuuuU.',
    '.uuuuuuuuuuuuuU.',
    '.UUubuuuuuuuuUU.',
    '...ubuuuuuuuU...',
    '...ubuuuuuuuU...',
    '...uuuuuuuuuU...',
    '...uuuuuuuuuU...',
    '...uuuuuuuuuU...',
    '...UUUUUUUUUn...',
    '................',
    '................',
]
G['calendar'] = [
    '................',
    '................',
    '....g......g....',
    '..rrgrrrrrrgrr..',
    '..rRrrrrrrrrrm..',
    '..rrrrrrrrrrmm..',
    '..WWWWWWWWWWWw..',
    '..WWgWWgWWgWWw..',
    '..WWWWWWWWWWWw..',
    '..WWgWWgWWuWWw..',
    '..WWWWWWWWWWWw..',
    '..WWgWWgWWWWWw..',
    '..wwwwwwwwwwwg..',
    '................',
    '................',
    '................',
]
G['crown'] = [
    '................',
    '................',
    '................',
    '.Y.....YY.....y.',
    '.yy...yyyy...yO.',
    '.yYy.yYyyyy.yyO.',
    '.yYyyyyyyyyyyyO.',
    '.yYyyrryyuuyyyO.',
    '.yYyyrryyuuyyyO.',
    '.yyyyyyyyyyyyyO.',
    '.OOOOOOOOOOOOOo.',
    '.ooooooooooooooo'[:15] + '.',
    '................',
    '................',
    '................',
    '................',
]
G['crystal'] = [
    '................',
    '.......P........',
    '......PPp.......',
    '.....PPppq......',
    '.....PPppq......',
    '....PPpppqq.....',
    '....PPpppqq.....',
    '....PPppqqq.....',
    '....Ppppqqq.....',
    '.....ppqqQ......',
    '.....ppqqQ......',
    '...wwWwwwwgg....',
    '...wWwwwwwgG....',
    '...ggggggGGG....',
    '................',
    '................',
]
FACE_A = ['hhhhhhhh', 'hHhhhhhh', 'hSSSSSSh', 'SSSSSSSS', 'SWuSSuWS', 'SSSssSSS', 'SSsTTsSS', 'sSSSSSSs']
FACE_B = ['eeeeeeee', 'efeeeeee', 'eSSSSSSe', 'SSSSSSSS', 'SWvSSvWS', 'SSSssSSS', 'SSSTTSSS', 'sSSSSSSs']


# The skin editor's tools (owner 2026-12-17: "make the skin editor better because its really hard to edit ur skin").
G['pencil'] = [
    '................',
    '...........rr...',
    '..........rRrm..',
    '.........wwrrrm.',
    '........OgwwrM..',
    '.......OyyGgM...',
    '......OYyyoG....',
    '.....OYyyo......',
    '....OYyyo.......',
    '...OYyyo........',
    '..SSyyo.........',
    '..SsSo..........',
    '.kSss...........',
    '.kk.............',
    '................',
    '................',
]
G['bucket'] = [
    '................',
    '.......gg.......',
    '......g..g......',
    '.....gWg.g......',
    '....gWwwgg......',
    '...gWwwwwg..u...',
    '..gWwwwwwwguBu..',
    '..GgwwwwwwGgbb..',
    '...GgwwwwGG.bb..',
    '....GgwwGG..ub..',
    '.....GgGG...ub..',
    '......GG....uu..',
    '.............u..',
    '................',
    '................',
    '................',
]
G['dropper'] = [
    '................',
    '...........GG...',
    '..........GggG..',
    '.........GgwgG..',
    '.......GGgggG...',
    '........GggG....',
    '.......wGGG.....',
    '......wWgGG.....',
    '.....wWcg.......',
    '....wWcg........',
    '...wcdg.........',
    '...cdg..........',
    '..cdg...........',
    '..cd............',
    '................',
    '................',
]
G['eraser'] = [
    '................',
    '................',
    '.........PP.....',
    '........PRRP....',
    '.......PRRRrP...',
    '......PRRRrrr...',
    '.....WWRRrrm....',
    '....WWwwrrm.....',
    '...WWwwwwm......',
    '...WwwwgG.......',
    '...wwwgG........',
    '....ggG.........',
    '................',
    '..GGGGGGGGGGGG..',
    '................',
    '................',
]
G['sun'] = [
    '................',
    '.......yy.......',
    '.......yy.......',
    '..yy........yy..',
    '..yy.YYYYy..yy..',
    '....YYYYYyy.....',
    '....YYYyyyO.....',
    '.yy.YYyyyyO.yy..',
    '.yy.YyyyyyO.yy..',
    '....yyyyyOO.....',
    '.....yyOOO......',
    '..yy........yy..',
    '..yy...yy...yy..',
    '.......yy.......',
    '................',
    '................',
]
G['moon'] = [
    '................',
    '.....BBBB.......',
    '....BBBb........',
    '...BBBb.........',
    '...BBb..........',
    '..BBBb..........',
    '..BBbb..........',
    '..BBbb..........',
    '..Bbbbu......u..',
    '..bbbbbu...uuu..',
    '...bbbbbuuuuu...',
    '...ubbbbuuuU....',
    '....uuuuuUU.....',
    '......UUU.......',
    '................',
    '................',
]
G['mirror'] = [
    '................',
    '.......ww.......',
    '.......ww.......',
    '......c.........',
    '....ccd.ww.gg...',
    '...cccd.ww.ggg..',
    '..ccccd....gggg.',
    '.cccccd.ww.ggggg',
    '..ccccd.ww.gggg.',
    '...cccd....ggg..',
    '....ccd.ww.gg...',
    '......d.ww......',
    '................',
    '.......ww.......',
    '.......ww.......',
    '................',
]
G['undo'] = [
    '................',
    '................',
    '....l...........',
    '...ll...........',
    '..lLl...........',
    '.lLLllllllv.....',
    '.lLLLLLLLllv....',
    '..lLl....vllv...',
    '...ll.....vlv...',
    '....l.....vlv...',
    '.........vllv...',
    '...llllllllv....',
    '...vvvvvvvv.....',
    '................',
    '................',
    '................',
]
G['redo'] = [
    '................',
    '................',
    '...........l....',
    '...........ll...',
    '...........lLl..',
    '.....vllllllLLl.',
    '....vllLLLLLLLl.',
    '...vllv....lLl..',
    '...vlv.....ll...',
    '...vlv.....l....',
    '...vllv.........',
    '....vllllllll...',
    '.....vvvvvvvv...',
    '................',
    '................',
    '................',
]

# Pictures on the Ideas board.
G['picture'] = [
    '................',
    '................',
    '.wwwwwwwwwwwwww.',
    '.wuuuuuuuuuuuuw.',
    '.wuuuuuuuuYYuuw.',
    '.wbbbbbbbbYYbbw.',
    '.wbbbbbbbbbbbbw.',
    '.wbbbvbbbbbbbbw.',
    '.wBBvvvBBBvBBBw.',
    '.wBvvvvvBvvvBBw.',
    '.wvvvVvvvvvvvvw.',
    '.wvVVVVvvVVvvvw.',
    '.wVVVVVVVVVVVVw.',
    '.wwwwwwwwwwwwww.',
    '................',
    '................',
]

# Stage 5: friends, chat, parties, watching, the owner's panel and tools.
G['chat'] = [
    '................',
    '................',
    '..WWWWWWWWWWWW..',
    '.WWWWWWWWWWWWWw.',
    '.WWuuuuuuuuWWWw.',
    '.WWWWWWWWWWWWWw.',
    '.WWuuuuuuuuuWWw.',
    '.WWWWWWWWWWWWWw.',
    '.WWuuuuuWWWWWww.',
    '.WWWWWWWWWWWWww.',
    '..wwwwwwwwwwww..',
    '...WWw..........',
    '...Ww...........',
    '...w............',
    '................',
    '................',
]
G['send'] = [
    '................',
    '.B..............',
    '.BBB............',
    '.bBBBB..........',
    '.bbBBBBB........',
    '..bbbBBBBB......',
    '...bbbbbBBBBB...',
    '....WWWWWWWWWWW.',
    '...uuuuubbbbb...',
    '..uuuuubbbb.....',
    '.uuuuubbb.......',
    '.uuuUbb.........',
    '.uUUu...........',
    '.UU.............',
    '................',
    '................',
]
G['flag'] = [
    '................',
    '..WW............',
    '..WwRRRR...RR...',
    '..WwRrrrRRRrr...',
    '..Wwrrrrrrrrr...',
    '..Wwrrrrrrrrm...',
    '..Wwrrrrrrrrm...',
    '..Wwrrmmrrrrm...',
    '..Wwmm..mmmmm...',
    '..Ww............',
    '..Ww............',
    '..Ww............',
    '..Ww............',
    '..Ww............',
    '................',
    '................',
]
G['block'] = [
    '................',
    '.....rrrrr......',
    '...RRrrrrrrr....',
    '..RRrr...rrrm...',
    '..Rrrr.....rrm..',
    '.Rrrrrr....rrm..',
    '.Rrr.rrr....rmm.',
    '.Rrr..rrr...rmm.',
    '.rrr...rrr..rmm.',
    '.rrr....rrr.rmm.',
    '..rrr....rrrmm..',
    '..rrr.....rmmm..',
    '...rrrr..rrmm...',
    '....mrrrrrmm....',
    '......mmmm......',
    '................',
]
G['eye'] = [
    '................',
    '................',
    '................',
    '.....WWWWWW.....',
    '...WWWWWWWWWw...',
    '..WWWWuuuuWWWw..',
    '.WWWWuUkkUuWWWw.',
    '.WWWubkWkkUuWWw.',
    '.WWWubkkkkUuWWw.',
    '.wWWWuUkkUuWWww.',
    '..wWWWuuuuWWww..',
    '...wwWWWWWWww...',
    '.....wwwwww.....',
    '................',
    '................',
    '................',
]
G['addfriend'] = [
    '................',
    '....HHHHH.......',
    '...HHHHHHH......',
    '...HSSSSSh......',
    '...HSkSkSh......',
    '...SSSSSSs......',
    '....SSSSs.......',
    '.....Ss.....ll..',
    '..bbbuubbb..lv..',
    '.bbbuuuuuuLlllv.',
    '.buuuuuuuulllvv.',
    '.buuuuuuuU..lv..',
    '.buuuuuuuU..vv..',
    '.buuuuuuUU......',
    '................',
    '................',
]
G['key'] = [
    '................',
    '................',
    '...yyyy.........',
    '..yYYyyO........',
    '.yYyooyyO.......',
    '.yYo..oyO.......',
    '.yYo..oyyyyyyyO.',
    '.yyyooyyyyyyyyO.',
    '..yyyyyOOoOOyoO.',
    '...yyyO....yo.y.',
    '...........O..O.',
    '................',
    '................',
    '................',
    '................',
    '................',
]
G['door'] = [
    '................',
    '..AAAAAAAAA.....',
    '..AaaaaaaaaH....',
    '..AaTTTaTTTH....',
    '..AaTxTaTxTH....',
    '..AaTTTaTTTH....',
    '..AaaaaaaaaH....',
    '..AaaaaaayaH....',
    '..AaTTTaTTTH....',
    '..AaTxTaTxTH....',
    '..AaTxTaTxTH....',
    '..AaTTTaTTTH....',
    '..AaaaaaaaaH....',
    '..HHHHHHHHHH....',
    '................',
    '................',
]
G['dice'] = [
    '................',
    '................',
    '...WWWWWWWWWW...',
    '..WWWWWWWWWWww..',
    '..WWkkWWWkkWww..',
    '..WWkkWWWkkWww..',
    '..WWWWWWWWWWww..',
    '..WWWWkkWWWWww..',
    '..WWWWkkWWWWww..',
    '..WWWWWWWWWWww..',
    '..WWkkWWWkkWww..',
    '..WWkkWWWkkWww..',
    '..WWWWWWWWWwww..',
    '...wwwwwwwwww...',
    '................',
    '................',
]
G['horn'] = [
    '................',
    '...........rr...',
    '.........rrRr...',
    '.......WWrRrr.y.',
    '.....WWWWrrrr..y',
    '..uuWWWWWrrrr.y.',
    '.buuWWWWWrrrr..y',
    '.buuWWWWWrrrr.y.',
    '.buuWWWWwrrrr..y',
    '..uuwwwwwrrrm.y.',
    '...uu.wwwrrrm...',
    '...uU....rrmm...',
    '...uU......mm...',
    '...UU...........',
    '................',
    '................',
]
G['hammer'] = [
    '................',
    '......ggggww....',
    '....wWWWWWWwg...',
    '...wWWWWWWwwgg..',
    '...gwwwwwwggg...',
    '....gg.AaTgg....',
    '.......AaT......',
    '......AaT.......',
    '......AaT.......',
    '.....AaT........',
    '.....AaT........',
    '....AaT.........',
    '....AaT.........',
    '...aTT..........',
    '................',
    '................',
]
G['gift'] = [
    '................',
    '...yy....yy.....',
    '..yOOy..yOOy....',
    '..yO.yyyy.Oy....',
    '...yyyOOyyy.....',
    '.pppppyypppppq..',
    '.pPPPPyyPPPppq..',
    '.pppppyypppppq..',
    '..qqqqOOqqqqq...',
    '..ppppyyppppq...',
    '..ppppyyppppq...',
    '..ppppyyppppq...',
    '..ppppyyppppq...',
    '..qqqqOOqqqqq...',
    '................',
    '................',
]
G['trash'] = [
    '................',
    '.....wwww.......',
    '.....g..g.......',
    '..WWWWWWWWWWw...',
    '..wwwwwwwwwwg...',
    '................',
    '...WWwWWwWWg....',
    '...WwgWwgWwg....',
    '...WwgWwgWwg....',
    '...WwgWwgWwg....',
    '...WwgWwgWwg....',
    '...WwgWwgWwg....',
    '...wwgwwgwwg....',
    '....gggggggg....',
    '................',
    '................',
]
G['reply'] = [
    '................',
    '................',
    '.....b..........',
    '....bb..........',
    '...bBb..........',
    '..bBBbbbbbb.....',
    '.bBBBBBBBBBbb...',
    '..uBBbbbbbbbbb..',
    '...uBb....ubbb..',
    '....ub......ubb.',
    '.....u.......ub.',
    '.............ub.',
    '.............u..',
    '................',
    '................',
    '................',
]
G['smile'] = [
    '................',
    '.....yyyyyy.....',
    '...yyYYYyyyyy...',
    '..yYYYyyyyyyyO..',
    '..yYkkyyyykkyO..',
    '.yYYkkyyyykkyyO.',
    '.yYyyyyyyyyyyyO.',
    '.yYyyyyyyyyyyyO.',
    '.yyykyyyyyykyyO.',
    '.yyykkkkkkkkyOO.',
    '..yyykRRRRkyyO..',
    '..yyyykkkkyyOO..',
    '...yyyyyyyyOO...',
    '.....OOOOOO.....',
    '................',
    '................',
]
G['copy'] = [
    '................',
    '.wwwwwwwww......',
    '.wGGGGGGGw......',
    '.wGGGGGGGw......',
    '.wGGWWWWWWWWWW..',
    '.wGGWWWWWWWWWw..',
    '.wGGWWuuuuuWWw..',
    '.wGGWWWWWWWWWw..',
    '.wGGWWuuuuuWWw..',
    '.wwwWWWWWWWWWw..',
    '....WWuuuWWWWw..',
    '....WWWWWWWWWw..',
    '....wwwwwwwwww..',
    '................',
    '................',
    '................',
]
G['mute'] = [
    '................',
    '................',
    '......ww........',
    '.....www........',
    '.wwwwwWw.rr..rr.',
    '.wWWWWWw..rrrr..',
    '.wWWWWWw...rr...',
    '.wWWWWWw...rr...',
    '.wWWWWWw..rrrr..',
    '.ggwwwWw.rr..rr.',
    '.....gww........',
    '......gw........',
    '................',
    '................',
    '................',
    '................',
]
G['pause'] = [
    '................',
    '................',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...WWWw..WWWw...',
    '...wwww..wwww...',
    '................',
    '................',
    '................',
]
G['play'] = [
    '................',
    '...ll...........',
    '...lLll.........',
    '...lLLLll.......',
    '...lLLLLLll.....',
    '...lllLLLLLll...',
    '...lllllllllll..',
    '...llllllllllvv.',
    '...llllllllvv...',
    '...llllllvv.....',
    '...llllvv.......',
    '...llvv.........',
    '...vv...........',
    '................',
    '................',
    '................',
]
G['camera'] = [
    '................',
    '................',
    '.....wwwww......',
    '....wGGGGGw.....',
    '.WWWWWWWWWWWWWw.',
    '.WrrWWggggWWWWw.',
    '.WWWWgbbbugWWWw.',
    '.WWWgbBBbbugWWw.',
    '.WWWgbBbbbugWWw.',
    '.WWWgbbbbuugWWw.',
    '.WWWWguuuugWWww.',
    '.wwwwwggggwwwww.',
    '................',
    '................',
    '................',
    '................',
]
G['bars'] = [
    '................',
    '................',
    '...........rr...',
    '...........Rrm..',
    '...........Rrm..',
    '......yy...Rrm..',
    '......YyO..Rrm..',
    '......YyO..Rrm..',
    '.uu...YyO..Rrm..',
    '.BbU..YyO..Rrm..',
    '.BbU..YyO..Rrm..',
    '.BbU..YyO..Rrm..',
    '.wwwwwwwwwwwwww.',
    '................',
    '................',
    '................',
]
G['list'] = [
    '................',
    '..WWWWWWWWWWW...',
    '..WWWWWWWWWWWw..',
    '..WuuWggggggWw..',
    '..WuuWWWWWWWWw..',
    '..WWWWWWWWWWWw..',
    '..WllWggggggWw..',
    '..WllWWWWWWWWw..',
    '..WWWWWWWWWWWw..',
    '..WyyWggggggWw..',
    '..WyyWWWWWWWWw..',
    '..WWWWWWWWWWWw..',
    '..WWWWWWWWWWWw..',
    '...wwwwwwwwwww..',
    '................',
    '................',
]
G['bot'] = [
    '................',
    '.......rr.......',
    '.......rr.......',
    '.......gg.......',
    '..WWWWWWWWWWWw..',
    '..WWWWWWWWWWWw..',
    '..WWccWWWWccWw..',
    '.gWWccWWWWccWwg.',
    '.gWWccWWWWccWwg.',
    '..WWWWWWWWWWWw..',
    '..WWkkkkkkkkWw..',
    '..WWWWWWWWWWww..',
    '..wwwwwwwwwwww..',
    '................',
    '................',
    '................',
]
G['hand'] = [
    '................',
    '.....ss.........',
    '.....sS.ss......',
    '.....sS.sS.ss...',
    '..s..sS.sS.sS...',
    '..sS.sS.sS.sS...',
    '..sS.sSSSSSSS...',
    '..sSSSSSSSSSs...',
    '..sSSSSSSSSSs...',
    '...sSSSSSSSSs...',
    '...ssSSSSSSss...',
    '....sssssss.....',
    '.....uuuuu......',
    '.....uuuuU......',
    '................',
    '................',
]

def face(rows, scale, ox, oy, img):
    for r, ln in enumerate(rows):
        for c, ch in enumerate(ln):
            for dy in range(scale):
                for dx in range(scale):
                    put(img, ox + c * scale + dx, oy + r * scale + dy, ch)
    return img


# ------------------------------------------------------------------ formula icons
def target():
    img = blank()
    rings = [(6.5, 'rmmM'), (5.0, 'WWww'), (3.5, 'rrmm'), (2.0, 'WWww'), (1.0, 'rrrr')]
    for rad, tones in rings:
        shaded_disc(img, 8, 8, rad, list(tones))
    return img


def clock():
    img = blank()
    shaded_disc(img, 8, 8, 6.6, list('YyOo'))
    shaded_disc(img, 8, 8, 5.0, list('WWwg'))
    line(img, 8, 8, 8, 4.4, 'k')
    line(img, 8, 8, 10.6, 9.2, 'u')
    put(img, 8, 8, 'k')
    return img


def gear():
    img = blank()
    def teeth(x, y, d):
        a = math.atan2(y, x)
        on_tooth = (math.cos(a * 8) > 0.35)
        return d <= (6.8 if on_tooth else 5.2)
    shaded_disc(img, 8, 8, 6.8, list('WwgG'), hole=2.2, keep=lambda x, y, d: teeth(x, y, d))
    return img


def search():
    img = blank()
    shaded_disc(img, 6.5, 6.5, 5.0, list('wgGk'), hole=3.4)
    shaded_disc(img, 6.5, 6.5, 3.4, list('BBbu'))
    line(img, 10.2, 10.2, 13.4, 13.4, 'H', 2)
    return img


def signal():
    img = blank()
    for i, (x, top) in enumerate(((2, 11), (5, 8), (8, 5), (11, 2))):
        for r in range(top, 14):
            for dx in range(2):
                put(img, x + dx, r, 'L' if r == top else 'l' if dx == 0 else 'v')
    return img


def plus():
    img = blank()
    for r in range(3, 13):
        for c in range(6, 10):
            put(img, c, r, 'L' if c == 6 else 'l' if c < 9 else 'v')
    for r in range(6, 10):
        for c in range(3, 13):
            put(img, c, r, 'L' if r == 6 else 'l' if r < 9 else 'v')
    return img


def check():
    img = blank()
    line(img, 2.5, 8.5, 6, 12, 'l', 2)
    line(img, 6, 12, 13, 4, 'l', 2)
    return img


def people():
    img = blank()
    face(FACE_B, 1, 7, 1, img)
    for r in range(10, 15):
        for c in range(6, 16):
            put(img, c, r, 'q' if c > 13 else 'p')
    fr = outline(face(FACE_A, 1, 1, 4, blank()))
    body = blank()
    for r in range(13, 16):
        for c in range(0, 10):
            put(body, c, r, 'u' if c > 1 else 'b')
    a = fr[..., 3] > 0
    img[a] = fr[a]
    b = body[..., 3] > 0
    img[b] = body[b]
    return img


def head():
    return face(FACE_A, 2, 0, 0, blank())


def swords(sprite):
    img = blank()
    for flip in (True, False):
        s = sprite[:, ::-1] if flip else sprite
        a = s[..., 3] > 0
        img[a] = s[a]
    return img


def build(sword_sprite=None):
    # A bed and a flag for every team (red is the plain one).
    for team, to in (('blue', 'buU'), ('green', 'lvV'), ('yellow', 'YyO')):
        for k in ('bed', 'flag'):
            G[f'{k}-{team}'] = [ln.translate(str.maketrans('Rrm', to)) for ln in G[k]]
    icons = {k: outline(from_grid(v)) for k, v in G.items()}
    icons.update({k: outline(f()) for k, f in (('target', target), ('clock', clock), ('gear', gear),
                                               ('search', search), ('signal', signal), ('plus', plus),
                                               ('check', check), ('people', people), ('head', head))})
    if sword_sprite is not None:
        icons['swords'] = swords(sword_sprite)
    return icons


# ------------------------------------------------------------------ tier crests
TIER_METAL = {
    1: ['fff4b8', 'f7cf4a', 'd9a222', 'a8700f', '4f3305'],     # gold
    2: ['ffffff', 'dfe6ef', 'aab4c3', '7a8596', '323a47'],     # silver
    3: ['ffd2a8', 'e9975a', 'c26d33', '8a4a1f', '3b1d0a'],     # bronze
    4: ['c9fff4', '6fe0cd', '3cb3a1', '247a6d', '0b3a33'],     # teal
    5: ['dfe3ea', 'a4adbb', '7c8697', '586274', '262c36'],     # iron
}
DIGITS = {
    '1': ['.#.', '##.', '.#.', '.#.', '###'],
    '2': ['##.', '..#', '.#.', '#..', '###'],
    '3': ['##.', '..#', '.#.', '..#', '##.'],
    '4': ['#.#', '#.#', '###', '..#', '..#'],
    '5': ['###', '#..', '##.', '..#', '##.'],
}


def crest(tier, high):
    """A 24x28 pixel crest: metal rim by tier, dark field, the tier number, and one (low) or two (high) chevrons."""
    W, H = 24, 28
    img = np.zeros((H, W, 4), np.uint8)
    m = [hx(c) for c in TIER_METAL[tier]]
    def inside(c, r, inset=0.0):
        x, y = c + 0.5 - W / 2, r + 0.5
        top, bot, mid = 1 + inset, H - 1 - inset, 16
        half = W / 2 - 1 - inset
        if y < top or y > bot:
            return False
        if y < top + 2 and abs(x) > half - (top + 2 - y):
            return False
        if y <= mid:
            return abs(x) <= half
        return abs(x) <= half * (1 - (y - mid) / (bot - mid)) ** 0.9
    field = [hx('1b2436'), hx('141b2a'), hx('0e1420')]
    for r in range(H):
        for c in range(W):
            if not inside(c, r):
                continue
            if not inside(c, r, 2.0):
                k = 0 if (r < 4 and c < W / 2) else 1 if c < W / 2 else 2 if r < 17 else 3
                img[r, c, :3] = m[k]
            else:
                img[r, c, :3] = field[0 if r < 9 else 1 if r < 18 else 2]
            img[r, c, 3] = 255
    # inner bevel: a light line inside the rim on the top left
    for r in range(H):
        for c in range(W):
            if inside(c, r, 2.0) and not inside(c, r, 3.0) and (c < W / 2 and r < 18):
                img[r, c, :3] = (np.array(img[r, c, :3], float) * 0.5 + np.array(m[3]) * 0.5).astype(np.uint8)
    # chevrons above the number: one for Low, two for High (as MCTiers marks High with a double arrow)
    chev = ['...##...', '..####..', '.##..##.', '##....##']
    for y0 in ((4, 7) if high else (6,)):
        for r, ln in enumerate(chev):
            for c, ch in enumerate(ln):
                if ch == '#':
                    img[y0 + r, W // 2 - 4 + c, :3] = m[0] if r < 2 else m[1]
    # digit, 3x5 scaled x2
    dg = DIGITS[str(tier)]
    ox, oy = W // 2 - 3, 12 if high else 11
    for r, ln in enumerate(dg):
        for c, ch in enumerate(ln):
            if ch == '#':
                for dy in range(2):
                    for dx in range(2):
                        img[oy + r * 2 + dy, ox + c * 2 + dx, :3] = m[0] if r < 2 else m[1]
    a = img[..., 3] > 0
    out = img.copy()
    for r in range(H):
        for c in range(W):
            if a[r, c]:
                continue
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                rr, cc = r + dr, c + dc
                if 0 <= rr < H and 0 <= cc < W and a[rr, cc]:
                    out[r, c, :3] = m[4]
                    out[r, c, 3] = 255
                    break
    return out


def crest_empty():
    """Unranked crest: a dashed grey outline."""
    img = crest(5, False)
    a = img[..., 3] > 0
    g = img.copy()
    g[..., :3] = (g[..., :3].astype(float) * 0.35 + 20).astype(np.uint8)
    g[..., 3] = np.where(a, 150, 0)
    return g
