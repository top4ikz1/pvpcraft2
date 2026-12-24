"""More 16x16 menu icons in the style of ui_icons.py: one for every setting and every rule of a custom lobby (owner,
2026-12-23: "rework these parts of the game because they are WAY too plain"). Each is a small grid, put in the middle."""
import numpy as np
from .ui_icons import PAL, blank, from_grid, hx, line, outline, put, shaded_disc


def g(*rows):
    """A grid of any size up to 14 x 14, centered, with the dark outline round it."""
    w = max(map(len, rows))
    top, left = (16 - len(rows)) // 2, (16 - w) // 2
    full = ['.' * 16] * top + ['.' * left + r.ljust(w, '.') + '.' * (16 - left - w) for r in rows]
    full += ['.' * 16] * (16 - len(full))
    return outline(from_grid(full))


I = {}
I['mouse'] = g('..wWWWw..', '.wWWkWWw.', '.WWWkWWW.', '.WWWkWWWg', '.WWWWWWWg', '.WWWWWWWg', '.WWWWWWWg', '.WWWWWWWg', '.wWWWWWwg', '..wWWWwg.', '...ggggg.')
I['updown'] = g('....CC....', '...CccC...', '..CccccC..', '.CccccccC.', '....cc....', '....cc....', '....dd....', '....dd....', '.dddddddd.', '..dddddd..', '...dddd...', '....dd....')
I['leftright'] = g('...C....d...', '..Cc....dd..', '.Ccc....ddd.', 'CccccccddddD', 'CccccccddddD', '.ccc....ddD.', '..cc....dD..', '...c....D...')
I['bulb'] = g('...YYYY...', '..YYYyyy..', '.YYYyyyyy.', '.YYyyyyyO.', '.YyyyyyyO.', '..yyyyyO..', '...yyyO...', '...gwwg...', '...gwwg...', '...gGGg...', '....GG....')
I['shade'] = g('..YYy.......', '.YYyyO......', '.YyyyO......', '..yOO..llll.', '......LLllvv', '......Lllvvv', '......llvvvV', '......lvvvVV', '...kkkkkkkkk', '..kkkkkkkkk.', '.kkkkkkkk...')
I['cloud'] = g('....WWWW....', '..WWWWWWW...', '.WWWWWWWWWW.', 'WWWWWWWWWWWw', 'WWWWWWWWWwww', 'wWWWWWwwwwwB', '.wwwwwwwBBB.')
I['plant'] = g('......LL..', '.LL..Lll..', 'LllL.lLv..', '.lllLlv...', '..vllv.LL.', '....vvLlll', '...LvvllV.', '..LllvV...', '...llv....', '....vV....', '...aaaa...', '..xAAaax..')
I['corner'] = g('....WWWWWWW.', '...WWWWWWWw.', '..WWWWWWWww.', '.wwwwwwwggg.', '.wwwwwwGggg.', '.wwwwwwGggg.', '.wwwwwwGggG.', '.wwwwwgGgG..', '.wwwggGGG...', '.GGGGGGG....')
I['palette'] = g('...AAAAAA...', '..ArrAAyyA..', '.AArrAAyyAA.', '.AAAAAAAAAa.', 'AuuAAAAAllAa', 'AuuAAA..llAa', 'AAAAAA..AAa.', '.AppAAAAAa..', '.AppAAAaa...', '..aaaaaa....')
I['stairs'] = g('.........uuB', '.........uuB', '......uuubBB', '......uuubBB', '...uuubBBBBB', '...uuubBBBBB', 'uuubBBBBBBBB', 'uuubBBBBBBBB')
I['blur'] = g('....CC....', '....CC....', '...CccC...', '...cccc...', '..CccccC..', '..ccWcccc.', '.ccWcccccd', '.cccccccdd', '.ccccccddd', '..cccdddd.', '...ddddd..')
I['tilt'] = g('.......Ww...', '....WWWuuw..', '.WWWuuuuuw..', 'WuuuuuuLuuw.', 'WuuLLuLLLuw.', '.WuLLLllllw.', '.WLlllllllw.', '..WllllvvWw.', '..wvvWWWw...', '...www......')
I['gauge'] = g('....WWWW....', '..WWllyyWW..', '.WllllyyyrW.', '.Wlll..k.rrW', 'WlllW.k.WrrW', 'WllWWkkWWWrW', 'WWWWWkkWWWWW', '.ggggggggggg')
I['pixels'] = g('uuuBBBrrr', 'uuuBBBrrr', 'uuuBBBrrr', 'BBBrrryyy', 'BBBrrryyy', 'BBBrrryyy', 'lllyyyuuu', 'lllyyyuuu', 'lllyyyuuu')
I['fps'] = g('wwwwwwwwwwww', 'wkkkkkkkkkkw', 'wkllkkkkllkw', 'wklkkkklkklw', 'wkllkkklkklw', 'wklklkklkklw', 'wkllkkkkllkw', 'wkkkkkkkkkkw', 'wwwwwwwwwwww', '.....gg.....', '...gggggg...')
I['resize'] = g('uuuu........', 'uBB.........', 'uBuu........', 'u.uuu.......', '...uuu......', '....uuu.....', '.....uuu....', '......uuu.u.', '.......uuBu.', '........BBu.', '......uuuuu.')
I['motion'] = g('......WWWWW.', 'BBBB.WuuuuuW', '.....WuuuuuW', '.BBB.WuuuuuW', '.....WuuuuuW', 'BBBB.WuuuuuW', '......WWWWW.')
I['slide'] = g('WWWWWWWWWWWW', 'WnnnnWuuuuuW', 'WnnnnWubbbuW', 'WnBBnWubbbuW', 'WnnnnWuuuuuW', 'WnnnnWubbbuW', 'WnnnnWuuuuuW', 'WWWWWWWWWWWW')
I['press'] = g('uuuuuuuuuu..', 'uBBBBBBBBU..', 'uBbbbWbbbU..', 'uBbbbWWbbU..', 'UUUUUWWWUU..', '.....WWWW...', '.....WWWWW..', '.....WWWWWW.', '.....WWWW...', '.....W.WW...', '.......WW...')
I['pose'] = g('S...SSS...S.', 'SS..SkS..SS.', '.SS.SSS.SS..', '..rrrrrrr...', '...rrrrr....', '....rrr.....', '....rrr.....', '....uuu.....', '...uu.uu....', '...uu..uu...', '..hh....hh..')
I['spark'] = g('.....Y......', '.....Y...f..', '..f.YYY.....', '....YYY.....', 'YYYYYWYYYYY.', '..YYWWWYY...', 'YYYYYWYYYYY.', '....YYY.....', '..f.YYY..f..', '.....Y......', '.....Y......')
I['dots'] = g('.CC......pp.', '.Cc......pq.', '.....YY.....', '.....Yy.....', 'rR..........', 'rm......LL..', '........Lv..', '...uu.......', '...uU...ff..', '........fe..')
I['shake'] = g('B.WWWWWWWW.B', '..W......W..', 'B.W.yyyy.W.B', '..W.yOOy.W..', 'B.W.yOOy.W.B', '..W.yyyy.W..', 'B.W......W.B', '..WWWWWWWW..')
I['hurt'] = g('.rrr...rrr.', 'rRRrr.rrrrr', 'rRrrk.krrrm', 'rrrrrk.rrrm', '.rrrk.krrm.', '..rrrk.rm..', '...rk.km...', '....rkm....', '.....m.....')
I['speaker'] = g('....WW...u..', '...WWW....u.', 'gwwWWW.u..u.', 'gwwWWW..u.u.', 'gwwWWW..u.u.', 'gwwWWW.u..u.', '...WWW....u.', '....WW...u..')
I['keyboard'] = g('wwwwwwwwwwww', 'wWkWkWkWkWkw', 'wkkkkkkkkkkw', 'wkWkWkWkWkWw', 'wkkkkkkkkkkw', 'wWkWWWWWWkWw', 'wwwwwwwwwwww', 'gggggggggggg')
I['note'] = g('....ppppppp.', '....pPPPPPp.', '....ppppppp.', '....q.....q.', '....q.....q.', '....q.....q.', '..ppq...ppq.', '.pPpq..pPpq.', '.pppq..pppq.', '..qq....qq..')
I['number'] = g('........YYY.', '.......Y..Y.', 'rrrr...Y....', 'rrrr..YYY...', '.........Y..', '......Y..Y..', '.......YY...')
I['marker'] = g('WW......WW', 'WWW....WWW', '.WWW..WWW.', '..Ww..wW..', '..........', '..........', '..Ww..wW..', '.WWW..WWW.', 'WWW....WWW', 'WW......WW')
I['combo'] = g('.....ffff...', '.f.f.....f..', '..f....fff..', '.f.f.....f..', '.....ffff...', '............', 'eeeeeeeeeeee', 'yyyyyyyyyyyy', 'eeeeeeeeeeee')
I['keycap'] = g('.wwwwwwwwww.', 'wWWWWWWWWWWg', 'wWWWWkkWWWWg', 'wWWWkkkWWWWg', 'wWWWWkkWWWWg', 'wWWWWkkWWWWg', 'wWWWkkkkWWWg', 'wWWWWWWWWWWg', 'wwwwwwwwwwwg', '.gGGGGGGGGG.')
I['twenty'] = g('rrr..rrr.', '..r..r.r.', '..r..r.r.', 'rrr..r.r.', 'r....r.r.', 'r....r.r.', 'rrr..rrr.')
I['ghost'] = g('...wwwwww...', '..wWWWWWWw..', '.wWkkWWkkWw.', '.wWkkWWkkWw.', '.wWWWWWWWWw.', '.wWWWkkWWWw.', '.wWWWWWWWWw.', '.wWWWWWWWWw.', '.wW.wWW.wWw.', '.w...w...w..')
I['next'] = g('WW......WW', 'WWWW....WW', 'WWWWWW..WW', 'WWWWWWWWWW', 'WWWWWWWWWW', 'WWWWWW..WW', 'WWWW....WW', 'WW......WW')
I['prev'] = g('WW......WW', 'WW....WWWW', 'WW..WWWWWW', 'WWWWWWWWWW', 'WWWWWWWWWW', 'WW..WWWWWW', 'WW....WWWW', 'WW......WW')
I['stop'] = g('WWW..WWW', 'WWW..WWW', 'WWW..WWW', 'WWW..WWW', 'WWW..WWW', 'WWW..WWW', 'WWW..WWW', 'WWW..WWW')
# The rules of a match of your own.
I['gravity'] = g('....WWWW....', '....WuuW....', '....WuuW....', '....WuuW....', '.WWWWuuWWWW.', '..WuuuuuuW..', '...WuuuuW...', '....WuuW....', '.....WW.....', 'llllllllllll', 'aaaaaaaaaaaa')
I['jump'] = g('......LL....', '.....LllL...', '....LllllL..', '......ll....', '......ll....', '............', '....hhh.....', '....hAh.....', '....hAAhhh..', '....hAAAAAh.', '....WWWWWWW.')
I['run'] = g('....hhh.....', 'BB..hAh.....', '....hAAhhh..', 'BBB.hAAAAAh.', '....WWWWWWW.', '............', '.yyyyyyyyy..', '..OOOOOOO...')
I['reach'] = g('..........CC', '.........CcC', '........CcC.', '.......CcC..', '......CcC...', '.d...CcC....', '.dd.CcC.....', '..ddcC......', '..Add.......', '.AA.dd......', 'AA..........')
I['timer'] = g('...gwwwg....', '....ww......', '..WWWWWWW...', '.WWWWrWWWW..', '.WWWWrWWWWg.', '.WWWWrrrWWg.', '.WWWWWWWWWg.', '.WWWWWWWWWg.', '..WWWWWWWg..', '...ggggg....')
I['push'] = g('SSS....u....', 'SSSSS..uu...', 'SSSSSS.uuu..', 'SSSSSSuuuuu.', 'SSSSSS.uuu..', 'SSSSS..uu...', 'sss....u....')
I['infinity'] = g('..yyy...yyy..', '.yyOyy.yyOyy.', 'yy...yyy...yy', 'yy...yyy...yy', '.yyOyy.yyOyy.', '..yyy...yyy..')
I['shield'] = g('uuuuBBuuuuu', 'ubbbWWbbbbU', 'ubbbWWbbbbU', 'uWWWWWWWWWU', 'uWWWWWWWWWU', 'ubbbWWbbbbU', '.ubbWWbbbU.', '.ubbWWbbbU.', '..ubWWbbU..', '...uWWbU...', '....uUU....')
I['shrink'] = g('m..........m', 'mm...rr...mm', '.mm.r..r.mm.', '....r..r....', '..r......r..', '.r..WWWW..r.', '.r..WWWW..r.', '..r......r..', '....r..r....', '.mm.r..r.mm.', 'mm...rr...mm', 'm..........m')
I['fall'] = g('....u..u....', '..u......u..', '.....SS.....', '.....SS.....', '...rrrrrr...', '..S.rrrr.S..', '....uuuu....', '....u..u....', '............', 'vvvvvvvvvvvv', 'aaaaaaaaaaaa')
I['crit'] = g('.....W......', '..C..W..C...', '...C.W.C....', '....CWC.....', 'WWWWWWWWWWW.', '....CWC.....', '...C.W.C....', '..C..W..C...', '.....W......')
I['regen'] = g('.rr..rr.....', 'rRrrrrrr....', 'rrrrrrrm....', 'rrrrrrrm....', '.rrrrrm..L..', '..rrrm...L..', '...rm..LLLLL', '....m..LLLLL', '.........L..', '.........L..')
I['rounds'] = g('....yyyy....', '..yyYYYYyy..', '.yYY....YYy.', '.yY..kk..Yy.', 'yY..kkk...Yy', 'yY...kk...Yy', 'yY...kk...Oy', '.yY..kk..Oy.', '.yOO.kk.OOy.', '..yyOOOOyy..', '....yyyy....')
I['damage'] = g('.........WWw', '........WCcW', '.......WCcW.', '......WCcW..', '.....WCcW...', '.g..WCcW.rr.', '..gWCcW..rrr', '...gdW....rm', '..Agg.......', '.Aa..g......', 'Aa..........')
I['friendly'] = g('.SS......SS.', '.SS......SS.', 'uuuu....uuuu', 'uuuuu..uuuuu', 'uuuuSSSSuuuu', '.uu.SSSS.uu.', '.nn......nn.', '.nn......nn.')
I['none'] = g('..rrrrrr..', '.rr....rr.', 'rr....rrrr', 'r....rrr.r', 'r...rrr..r', 'r..rrr...r', 'r.rrr....r', 'rrrr....rr', '.rr....rr.', '..rrrrrr..')
I['save'] = g('uuuuuuuuuu.', 'uUWWWWWUuuu', 'uUWWWgWUuuu', 'uUWWWgWUuuu', 'uUWWWWWUuuu', 'uuuuuuuuuuu', 'uWWWWWWWWWu', 'uWggggggWWu', 'uWWWWWWWWWu', 'uWggggWWWWu', 'uuuuuuuuuuu')


def build():
    return I
