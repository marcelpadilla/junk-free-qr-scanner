from bench import *
# Firefox on Windows keeps its address bar in an installed web app and reports minimal-ui instead of standalone
MODE=lambda m:"{const m=window.matchMedia;window.matchMedia=q=>q.includes('display-mode')?{matches:q.split(',').some(x=>x.includes('%s'))}:m.call(window,q)};"%m
for mode,button in (('browser',True),('minimal-ui',False),('standalone',False)):
    c,pg=ctx(user_agent=UA['windows firefox'],init=STUB+NOASK+MODE(mode)); pg.goto(url); check('Firefox, '+mode+': camera runs',wait(pg,RUN,15000)>=0)
    check('  install button '+('there' if button else 'gone'),vis(pg,'install')==button); check('  no red cross on a computer, info button right',not vis(pg,'quit') and pg.evaluate("info.getBoundingClientRect().right>innerWidth-40")); check('  no errors',pg.errs==[],str(pg.errs[:3])); c.close()
c,pg=ctx(); pg.goto(url); check('Chrome itself understands the question',pg.evaluate("matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').media")=='(display-mode: standalone), (display-mode: minimal-ui)' and pg.evaluate('installed')==False and vis(pg,'install')); c.close(); done()
