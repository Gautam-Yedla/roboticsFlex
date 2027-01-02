import json, os, datetime
os.chdir(os.path.dirname(os.path.abspath(__file__)))
ROBOT='/_blob/b731e62c83d952f781b981cb391227e9'; CHASSIS='/_blob/18f9d0c8e4f81dada16f16d6310002d8'
PART={'battery':'/_blob/f6f805d885fc01d0c210dea86de21ba4','chip':'/_blob/2d78b56692d49058177b065fc361954e','driver':'/_blob/1b305713048a4b3a3fd91b4c49ca7aba','motor':'/_blob/03bd261e695e8e182b94ef0d6a3bc941','sensor':'/_blob/3ffc451f2ef4a4d6908661adeec97d8b'}
ICON={'Place':'<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
'Build':'<path d="M15 4a5 5 0 0 0-5 6.5L4 16.5 7.500 20l6-6A5 5 0 0 0 20 9l-3 3-4-1-1-4z"/>',
'Wiring':'<path d="M9 15l6-6M8 10l-3 3a4 4 0 0 0 6 6l3-3M16 14l3-3a4 4 0 0 0-6-6l-3 3"/>',
'Rules':'<path d="M9 4H7v6l-3 2 3 2v6h2M15 4h2v6l3 2-3 2v6h-2"/>',
'Predict':'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
'Run':'<path d="M7 5l12 7-12 7z"/>','Checks':'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'}
def icon(k,n=16): return f'<svg aria-hidden="true" width="{n}" height="{n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px;flex:none">{ICON[k]}</svg>'
KITCHEN='/_blob/a849322706d0d48493c01e32c57be5e3'; RUN='/_blob/5efbd66a1c3bf7a20bbf12b0eadbf9e5'
T={'light':dict(bg='#eef2f7',card='#ffffff',line='#d5dde8',ink='#0f172a',mute='#475569',soft='#f6f8fb',top='#0b2036',topink='#ffffff',topmute='#c3d2e6',
  acc='#0f766e',accink='#ffffff',accsoft='#d9f3ef',accdeep='#115e59',view='#dbe9f8',ok='#166534',oks='#dcfce7',bad='#991b1b',bads='#fee2e2',warn='#854d0e',warns='#fef3c7',
  later='#6d28d9',laters='#ede9fe',pwr='#dc2626',gnd='#111827',sig='#1d4ed8',mot='#7c3aed'),
 'dark':dict(bg='#0a1120',card='#111c2f',line='#263751',ink='#e8eef8',mute='#a7b7cc',soft='#16243b',top='#060c17',topink='#ffffff',topmute='#a7b7cc',
  acc='#2dd4bf',accink='#04211d',accsoft='#0f3b3a',accdeep='#99f6e4',view='#4a638c',ok='#86efac',oks='#0f2e1f',bad='#fca5a5',bads='#3a1620',warn='#fde68a',warns='#33270c',
  later='#c4b5fd',laters='#2a1f4d',pwr='#f87171',gnd='#cbd5e1',sig='#60a5fa',mot='#c084fc')}
c=None; SUF=''
def f(n): return f'{n}{SUF}.dc.html'
def bx(x='',extra=''): return f'<div style="background:{c["card"]};border:1px solid {c["line"]};border-radius:14px;box-sizing:border-box;padding:16px;display:flex;flex-direction:column;gap:12px;{extra}">{x}</div>'
def row(x,extra=''): return f'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;{extra}">{x}</div>'
def col(x,extra=''): return f'<div style="display:flex;flex-direction:column;gap:12px;{extra}">{x}</div>'
def h2(t,extra=''): return f'<h2 style="margin:0;font-size:17px;line-height:22px;{extra}">{t}</h2>'
def p(t,extra=''): return f'<p style="margin:0;font-size:13px;line-height:19px;color:{c["mute"]};{extra}">{t}</p>'
def span(t,extra=''): return f'<span style="{extra}">{t}</span>'
def btn(t,kind='ghost',extra='',aria=''):
    s={'primary':f'background:{c["acc"]};color:{c["accink"]};border:1px solid {c["acc"]}','ghost':f'background:{c["card"]};color:{c["ink"]};border:1px solid {c["line"]}',
       'on':f'background:{c["accsoft"]};color:{c["accdeep"]};border:1px solid {c["acc"]}'}[kind]
    a=f' aria-label="{aria}"' if aria else ''
    return f'<button type="button"{a} style="{s};min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;{extra}">{t}</button>'
def link(t,to,kind='primary',extra=''):
    s={'primary':f'background:{c["acc"]};color:{c["accink"]};border:1px solid {c["acc"]}','ghost':f'background:{c["card"]};color:{c["ink"]};border:1px solid {c["line"]}'}[kind]
    return f'<a href="{f(to)}" style="{s};display:flex;align-items:center;justify-content:center;min-height:44px;padding:0 16px;border-radius:10px;font-size:14px;font-weight:600;text-decoration:none;box-sizing:border-box;{extra}">{t}</a>'
def later(): return span('Later',f'font-size:11px;font-weight:700;padding:2px 7px;border-radius:99px;background:{c["laters"]};color:{c["later"]}')
def banner(x,kind,extra=''):
    return f'<div style="background:{c[kind+"s"]};color:{c[kind]};border-radius:12px;padding:12px 14px;font-size:14px;line-height:20px;{extra}">{x}</div>'
def field(i,label,val,extra='flex:1;min-width:80px'):
    return f'<div style="display:flex;flex-direction:column;gap:4px;{extra}"><label for="{i}" style="font-size:12px;color:{c["mute"]}">{label}</label><input id="{i}" value="{val}" style="width:100%;box-sizing:border-box;min-height:44px;border-radius:10px;border:1px solid {c["line"]};background:{c["soft"]};color:{c["ink"]};padding:0 10px;font:14px Inter,system-ui,sans-serif"></div>'
def spec(k,v): return f'<div style="display:flex;justify-content:space-between;gap:12px;font-size:13px;line-height:20px;border-bottom:1px solid {c["line"]};padding-bottom:6px"><span style="color:{c["mute"]}">{k}</span><b>{v}</b></div>'

STEPS=[('Place','Place'),('Build','Build'),('Wiring','Wiring'),('Rules','Rules'),('Predict','Predict'),('Run','Run'),('Checks','Checks')]
def target(k): return 'Main' if (k=='Build' and not SUF) else k
def header():
    nav=span('Simulator',f'padding:12px 16px;border-radius:10px;background:{c["acc"]};color:{c["accink"]};font-weight:600')
    for n in ['Learn','Challenges','Projects']: nav+=span(f'{n} {later()}',f'display:flex;gap:6px;align-items:center;color:{c["topmute"]};padding:0 10px')
    sel=lambda i,l,v:f'<label for="{i}" style="color:{c["topmute"]}">{l}</label><select id="{i}" style="min-height:44px;border-radius:10px;background:{c["top"]};color:#fff;border:1px solid #33496a;padding:0 10px;font:14px Inter,system-ui,sans-serif"><option>{v}</option></select>'
    return (f'<header style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:10px 24px;background:{c["top"]};color:{c["topink"]};font-size:14px">'
      +row(span('Robotics<span style="color:#2dd4bf">Flex</span>','font-size:21px;font-weight:700;margin-right:20px')+nav,'gap:10px')
      +row(btn('My creations','ghost')+sel('lvl','View level','Junior (8–12)')+sel('prof','Profile','Home')+span(f'Sign in {later()}',f'display:flex;gap:6px;color:{c["topmute"]}'),'gap:10px')+'</header>')
def stepbar(cur):
    s=''
    for i,(k,n) in enumerate(STEPS):
        on=k==cur
        s+=link(icon(k)+f'{i+1}. {n}',target(k),'primary' if on else 'ghost','min-width:96px')
    return f'<nav aria-label="Steps" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:12px 24px;background:{c["card"]};border-bottom:1px solid {c["line"]}">{row(s)}{row(btn("Undo")+btn("Redo"))}</nav>'
def doc(title,body,w,h):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>body{{margin:0}}a{{color:{c["acc"]}}}a:hover{{color:{c["accdeep"]}}}</style>
</helmet>
<div style="min-height:{h}px;background:{c["bg"]};color:{c["ink"]};font-family:Inter,system-ui,sans-serif">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
def page(cur,left,mid,right,lw=300,rw=340):
    return header()+stepbar(cur)+f'<main style="display:flex;flex-wrap:wrap;gap:16px;padding:16px 24px;align-items:stretch">{col(left,f"flex:1 1 {lw}px;max-width:100%;min-width:0;width:{lw}px")}{col(mid,"flex:999 1 560px;min-width:0")}{col(right,f"flex:1 1 {rw}px;min-width:0")}</main>'
def viewport(img,alt,overlay='',controls=True,h=600):
    v=f'<div style="position:relative;background:{c["view"]};border-radius:14px;height:{h}px;display:flex;align-items:center;justify-content:center;overflow:hidden"><img src="{img}" alt="{alt}" style="width:{"78%" if img==ROBOT else "100%"};height:{"78%" if img==ROBOT else "100%"};object-fit:contain">{overlay}</div>'
    if controls:
        v+=row(btn('3D view','on')+btn('Top')+btn('Side')+btn('Front')+btn('Orbit')+btn('Zoom +')+btn('Zoom −')+btn('Reset'),'justify-content:center')
    return bx(v)
def pill(t,pos='left:14px;top:14px'): return f'<div style="position:absolute;{pos};background:#0b2036;color:#fff;border-radius:10px;padding:9px 14px;font-size:13px;font-weight:600">{t}</div>'
def item(title,sub,on=False,tag='',img=''):
    st=f'border:1px solid {c["acc"]};background:{c["accsoft"]}' if on else f'border:1px solid {c["line"]};background:{c["card"]}'
    im=f'<img src="{img}" alt="" style="width:64px;height:48px;object-fit:contain">' if img else ''
    return f'<button type="button" style="{st};color:{c["ink"]};display:flex;align-items:center;gap:10px;text-align:left;border-radius:12px;padding:10px 12px;min-height:56px;font-family:Inter,system-ui,sans-serif;cursor:pointer">{im}<span style="flex:1"><b style="font-size:14px">{title}</b><br><span style="font-size:12px;color:{c["mute"]}">{sub}</span></span>{tag}</button>'

def place():
    left=bx(h2('Places')+item('Kitchen','Soapy patch before the table',True)+item('Hospital','Tall load, doorway')+item('Library','Wide basket, two shelves')+h2('Workshop · wire it yourself','margin-top:6px')+item('Empty','No wires yet · opens Wiring')+item('Half-wired','Motors and sensor left · opens Wiring')+item('Find the fault','Something is wrong · opens Wiring'))
    mid=viewport(KITCHEN,'Kitchen seen from above: robot, soapy patch, goal and table',pill('Kitchen · 5 m × 4 m'))
    right=bx(h2('Edit this place')+row(field('rw','Room width (m)','5')+field('rd','Room depth (m)','4'))+p('Between 1 and 20 m. Things that would fall outside move back in.')+field('fl','Base floor','Dry tile','')+h2('In the room')+spec('Table','0.8 × 1.6 m')+spec('Soapy patch','1.2 × 2.0 m')+row(btn('+ Add obstacle')+btn('+ Add soapy patch')))+bx(h2('Share')+row(btn('Save creation')+btn('Copy share link'))+btn('Open a shared file'))+link('Next: Build →','Build' if SUF else 'Main')
    return page('Place',left,mid,right)
def build():
    pic=lambda k:f'<img src="{PART[k]}" alt="" style="width:24px;height:18px;object-fit:contain;vertical-align:middle;margin-right:6px">'
    cats=row(btn('Chassis','on')+btn('Wheels')+btn(pic('motor')+'Motors')+btn(pic('sensor')+'Sensors')+btn(pic('battery')+'Power')+btn('Load'))
    left=bx(h2('Parts')+cats+item('Small chassis','40 × 36 cm · 5 kg',True,img=CHASSIS)+item('Large chassis','60 × 50 cm · 8 kg',img=CHASSIS)+item('Rover, 4 wheels','More grip, more motors',tag=later())+item('Tracked chassis','Rough ground',tag=later())+item('Line sensor','Follows a line',tag=later())+item('Li-ion battery 7.4 V','Rechargeable',tag=later()))
    mid=viewport(ROBOT,'The robot: two drive wheels, a support ball and a front distance sensor',pill('My robot · Small chassis'))
    right=bx(h2('Small chassis')+p('Two drive wheels and a support. 36 cm wide.')+spec('Size','40 × 36 cm')+spec('Deck height','15 cm')+spec('Mass','5 kg')+spec('Wheel spacing','30 cm'))+bx(h2('Your robot so far')+spec('Total mass (with 2 kg load)','9.5 kg')+spec('Top speed','1.50 m/s')+spec('Balance height','12 cm')+spec('Sensor reach','4 m'))+bx(row(btn('Save creation','ghost','flex:1')+link('Next: Rules →','Rules','primary','flex:1'))+p('This ready-made robot is already wired. Wiring opens for workshop robots.'))
    return page('Build',left,mid,right,320,320)

# wiring diagram
def seg(x1,y1,x2,y2,col_,w,dash,label):
    a=f'role="img" aria-label="{label}"' if label else 'aria-hidden="true"'
    if y1==y2:
        n=abs(x2-x1); st=f'left:{min(x1,x2)}px;top:{y1-4}px'; W,H=n,8; d=f'M 0 4 L {n} 4'
    else:
        n=abs(y2-y1); st=f'left:{x1-4}px;top:{min(y1,y2)}px'; W,H=8,n; d=f'M 4 0 L 4 {n}'
    ds=f'stroke-dasharray:{dash};' if dash else ''
    return f'<svg {a} width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="none" style="position:absolute;{st};width:{W}px;height:{H}px;overflow:visible;fill:none;stroke:{col_};stroke-width:{w};{ds}stroke-linecap:round"><path d="{d}"></path></svg>'
HOPS=[(232,140),(620,140),(276,430),(256,190),(750,250)]
def wires(fault):
    W=[('battery plus to chip power','pwr',[(180,100),(232,100),(232,190),(300,190)]),
       ('battery minus to chip gnd','gnd',[(180,140),(256,140),(256,230),(300,230)]),
       ('battery plus to driver power','pwr',[(232,100),(620,100),(620,150)]),
       ('battery minus to driver gnd','gnd',[(256,140),(690,140),(690,150)])]
    for i,y in enumerate([260,300,340,380]): W.append((f'chip p{i+1} to driver in{i+1}','sig',[(450,y),(580,y)]))
    W+=[('driver out1 to left motor b','mot',[(730,250),(775,250),(775,290),(820,290)]),
        ('driver out2 to left motor a','mot',[(730,290),(750,290),(750,230),(805,230),(805,250),(820,250)]),
        ('driver out3 to right motor a','mot',[(730,430),(820,430)]),('driver out4 to right motor b','mot',[(730,470),(820,470)]),
        ('chip 3v3 to sensor power','pwr',[(180,430),(300,430)]),('chip gnd to sensor gnd','gnd',[(300,230),(276,230),(276,465),(180,465)]),
        ('chip p5 to sensor trigger','sig',[(180,500),(300,500)]),('chip p6 to sensor echo','sig',[(180,535),(300,535)])]
    out=''
    for name,kind,pts in W:
        bad=fault and 'left motor' in name
        cut=[]
        for i in range(len(pts)-1):
            (x1,y1),(x2,y2)=pts[i],pts[i+1]
            hops=sorted(y for x,y in HOPS if x1==x2==x and min(y1,y2)<y<max(y1,y2))
            if not hops: cut.append((pts[i],pts[i+1],i==len(pts)-2)); continue
            edges=[min(y1,y2)]+[v for y in hops for v in (y-9,y+9)]+[max(y1,y2)]
            for a in range(0,len(edges),2): cut.append(((x1,edges[a]),(x1,edges[a+1]),i==len(pts)-2 and a==0))
        for a,b,last in cut:
            out+=seg(*a,*b,c['bad'] if bad else c[kind],5 if bad else 3,'8 7' if kind=='gnd' else '',name if last else '')
    for x,y in [(232,100),(256,140),(276,230)]:
        out+=f'<div style="position:absolute;left:{x-5}px;top:{y-5}px;width:10px;height:10px;border-radius:99px;background:{c["ink"]}"></div>'
    return out
def part(x,y,w,h,title,extra=''):
    return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;background:{c["soft"]};border:2px solid {extra or c["line"]};border-radius:14px;display:flex;align-items:flex-end;justify-content:center;padding:8px;text-align:center;font-size:14px;font-weight:700">{title}</div>'
def pin(px,py,name,side):
    # side: which side of its part the pin is on
    dot=f'<div style="position:absolute;left:{px-8}px;top:{py-8}px;width:16px;height:16px;box-sizing:border-box;border-radius:99px;background:{c["card"]};border:3px solid {c["ink"]}"></div>'
    pos={'right':f'left:{px-82}px;top:{py-9}px;width:70px;text-align:right','left':f'left:{px+13}px;top:{py-9}px;width:70px','top':f'left:{px-30}px;top:{py+11}px;width:60px;text-align:center'}[side]
    return dot+f'<div style="position:absolute;{pos};font-size:12px;line-height:18px;font-weight:600">{name}</div>'
def diagram(fault):
    e=c['bad'] if fault else ''
    parts=part(20,40,160,190,'Battery<br>4 × AA, 6 V')+part(20,388,160,196,'')+part(300,150,150,420,'Chip (Pico)')+part(580,150,150,420,'Motor driver')+part(820,200,150,130,'Left motor',e)+part(820,380,150,130,'Right motor')
    pins=pin(180,100,'plus +','right')+pin(180,140,'minus −','right')
    for y,n in zip([430,465,500,535],['power','gnd','trigger','echo']): pins+=pin(180,y,n,'right')
    for y,n in zip([190,230,430,500,535],['power','gnd','3v3','p5','p6']): pins+=pin(300,y,n,'left')
    for i,y in enumerate([260,300,340,380]): pins+=pin(450,y,f'p{i+1}','right')+pin(580,y,f'in{i+1}','left')
    pins+=pin(620,150,'power','top')+pin(690,150,'gnd','top')
    for y,n in zip([250,290,430,470],['out1','out2','out3','out4']): pins+=pin(730,y,n,'right')
    for y,n in zip([250,290,430,470],['a','b','a','b']): pins+=pin(820,y,n,'left')
    for k,x,y,w in [('battery',26,56,62),('sensor',28,440,66),('chip',372,450,72),('driver',620,482,70),('motor',900,226,60),('motor',900,406,60)]:
        parts+=f'<img src="{PART[k]}" alt="" style="position:absolute;left:{x}px;top:{y}px;width:{w}px">'
    title=f'<div style="position:absolute;left:20px;top:556px;width:160px;text-align:center;font-size:14px;font-weight:700">Distance sensor</div>'
    return f'<div style="overflow-x:auto"><div style="position:relative;width:990px;height:600px;margin:0 auto">{parts}{wires(fault)}{pins}{title}</div></div>'
def legend():
    def k(n,col_,dash): return row(f'<span style="display:inline-block;width:28px;border-top:3px {dash} {col_}"></span>'+span(n,'font-size:12px'),'gap:6px')
    return row(k('Power',c['pwr'],'solid')+k('Ground (dashed)',c['gnd'],'dashed')+k('Signal',c['sig'],'solid')+k('Motor',c['mot'],'solid'),'gap:20px')
def wiring(check):
    tools=row(btn('Wire','on')+btn('Remove a wire')+btn('Wire list (keyboard)')+btn('Clear all'))
    mid=bx(row(h2('Wire the robot')+tools,'justify-content:space-between')+p('Tap one pin, then another. Nothing is checked until you switch on.')+diagram(check)+legend())
    if not check:
        right=bx(h2('Find the fault')+p('Every wire is connected, but the robot does not drive properly. Find out why.')+spec('Wires connected','16')+link('⏻ Switch on &amp; check','WiringCheck')+p('Switching on shows what is wrong. Try to find it yourself first.'))+bx(h2('Battery')+row(btn('Fresh AA · 6.0 V','on')+btn('Worn AA · 4.8 V')))+bx(h2('Need help?')+btn('Turn on guided help')+p('Shows the next wire. Turning it on gives the answer away.'))
    else:
        right=bx(h2('Switched on')+banner('<b>Left motor wires are swapped, so it spins backwards.</b><br>The two wires are marked in the diagram.','bad')+btn('Remove these 2 wires','primary')+link('Back to wiring','Wiring','ghost')+link('Next: Rules →','Rules','ghost'))+bx(h2('What each wire does')+p('A motor turns the other way when its two wires change places.'))
    return header()+stepbar('Wiring')+f'<main style="display:flex;flex-wrap:wrap;gap:16px;padding:16px 24px">{col(mid,"flex:999 1 1020px;min-width:0")}{col(right,"flex:1 1 340px;min-width:0")}</main>'
def rulecard(n,when,do,last=False,on=False):
    b=c['acc'] if on else c['line']
    ctr='' if last else row(btn('Move up')+btn('Delete'))
    return f'<div style="border:2px solid {b};border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px">{row(span(f"Rule {n}","font-size:12px;font-weight:700;color:"+c["mute"]))}{row(span("When",f"width:40px;font-weight:700")+when)}{row(span("Do",f"width:40px;font-weight:700")+do)}{ctr}</div>'
def rules():
    left=bx(h2('Rule cards')+p('The top card that matches wins.')+rulecard(1,btn('Something is closer than ▾')+btn('front ▾')+btn('0.3 m'),btn('Stop ▾'),on=True)+rulecard(2,btn('I am at the goal ▾'),btn('Stop ▾'))+rulecard(3,span('Otherwise (always last)'),btn('Go to goal at ▾')+btn('1.0 m/s'),last=True)+btn('+ Add rule','on'))
    mid=viewport(KITCHEN,'Kitchen with the robot at its start',pill('Rules run top to bottom'))
    right=bx(h2('Load on top')+row(field('lm','Mass (kg)','2')+field('lw','Width (m)','0.2'))+field('lb','Height above deck (m)','0','')+p('A higher, heavier load makes the robot tip more easily.'))+bx(h2('Braking check')+p('On dry tile the robot can brake harder than on the soapy patch. Predict what that means before you run.'))+link('Next: Predict →','Predict')
    return page('Rules',left,mid,right,380,300)
def predict():
    outs=''.join(item(t,s,False) for t,s in [('Passes','Stops safely in the goal'),('Crashes','Hits something or a wall'),('Tips over','Falls'),('Stops outside','Misses the goal')])
    left=bx(h2('1. Where will it stop?')+banner('<b>Pin not placed yet.</b> Tap the floor in the 3D view.','warn')+row(field('px','Pin X (m)','')+field('py','Pin Y (m)',''))+btn('Confirm pin'))+bx(h2('Group round')+p('Everyone places a pin on this device.')+row(btn('Person 1','on')+btn('Person 2')+btn('Add person')))
    mid=viewport(KITCHEN,'Kitchen: tap the floor to place your prediction pin',pill('Tap the floor to place your pin'))
    right=bx(h2('2. What will happen?')+outs+h2('3. How sure are you?')+row(btn('Sure','on','flex:1')+btn('Not sure','ghost','flex:1'))+link('▶ Run simulation','Run')+link('Skip and run','Run','ghost'))
    return page('Predict',left,mid,right,300,340)
def run():
    ov=pill('0.7 m/s · Rule 1 · Soapy patch &nbsp;<span style="background:#b91c1c;border-radius:6px;padding:2px 8px">SLIDING</span>')+pill('Purple ghost = what the idea “brakes always work” expects','left:14px;bottom:14px')
    scrub=row(btn('❚❚ Pause','primary')+btn('Step')+btn('Restart')+'<label for="tl" style="font-size:12px">Time</label><input id="tl" type="range" value="82" style="flex:1;min-width:160px;min-height:44px">'+btn('Ghost on','on')+btn('Follow robot'))
    mid=bx(f'<div style="position:relative;background:{c["view"]};border-radius:14px;height:600px;overflow:hidden"><img src="{RUN}" alt="The robot slides past the goal into the table; a ghost robot stops earlier" style="width:100%;height:100%;object-fit:contain">{ov}</div>'+scrub)
    right=banner('<b style="font-size:18px">Crashed into an obstacle or wall</b>','bad')+bx(h2('What happened')+p('Slid too far: started braking at 1 m/s with 0.26 m gap, but on grip 0.1 it needed 0.51 m to stop.',f'color:{c["ink"]};font-size:15px;line-height:23px')+link('Fix rule 1 → Rules','Rules'))+bx(h2('Your prediction vs result')+spec('You guessed','Passes (Sure)')+spec('It did','Crashed')+spec('Your pin','0.11 m from where it stopped'))+bx(h2('Try next')+row(btn('Slow down and run again'))+row(btn('Save creation')+btn('Share challenge')))
    return header()+stepbar('Run')+f'<main style="display:flex;flex-wrap:wrap;gap:16px;padding:16px 24px">{col(mid,"flex:999 1 820px;min-width:0")}{col(right,"flex:1 1 360px;min-width:0")}</main>'
def checks():
    def card(t,sub,inside,res,action):
        return bx(h2(t)+p(sub)+inside+banner(res,'ok')+btn(action,'primary','margin-top:auto'),'flex:1 1 340px')
    a=card('1. How slippery is your floor?','Slide a rubber down a tray. Do it with an adult.',field('sh','Ramp height (cm)','20','')+row(field('d1','Try 1 (cm)','65')+field('d2','Try 2 (cm)','67')+field('d3','Try 3 (cm)','70')),'<b>Your grip: about 0.30</b> (middle of three tries)','Use my floor in this place')
    b=card('2. Does it fit your doorway?','Measure the opening with a ruler.',field('g','Opening (cm)','60','')+spec('Robot width','36 cm'),'<b>It fits</b>, with 24 cm to spare.','Use this gap in this place')
    d=card('3. Will your load tip it?','Weigh a box and measure it.',row(field('tm','Mass (kg)','10')+field('th','Height (cm)','40')+field('tb','Above deck (cm)','55')),'Put the load on the robot, then run to see what braking does.','Use this load on the robot')
    return header()+stepbar('Checks')+f'<main style="padding:24px;display:flex;flex-direction:column;gap:16px">{h2("Reality checks: 5-minute home tests","font-size:24px;line-height:30px")}{p("Your own measurements go into the 3D world. This is a learning tool, not proof that a real robot is safe.","font-size:15px")}<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:stretch">{a}{b}{d}</div></main>'

def phone_top(step,n,prev,nxt):
    dots=''.join(f'<span style="flex:1;height:5px;border-radius:9px;background:{c["acc"] if i<n else c["line"]}"></span>' for i in range(7))
    return (f'<header style="background:{c["top"]};color:#fff;padding:12px 16px;display:flex;align-items:center;justify-content:space-between"><b style="font-size:18px">Robotics<span style="color:#2dd4bf">Flex</span></b>{btn("Menu")}</header>'
      +f'<div style="padding:10px 12px;background:{c["card"]};display:flex;flex-direction:column;gap:8px"><div style="display:flex;align-items:center;gap:8px">{link("‹",prev,"ghost","min-width:44px;padding:0")}<b style="flex:1;text-align:center;font-size:15px">{n} of 7 · {step}</b>{link("›",nxt,"ghost","min-width:44px;padding:0")}</div><div style="display:flex;gap:4px">{dots}</div></div>')
def pv(img,alt,h,ov=''):
    return f'<div style="position:relative;background:{c["view"]};border-radius:14px;height:{h}px;overflow:hidden"><img src="{img}" alt="{alt}" style="width:100%;height:100%;object-fit:contain">{ov}</div>'
def phone_wrap(x): return f'<main style="padding:12px;display:flex;flex-direction:column;gap:10px">{x}</main>'
def ph_place():
    return phone_top('Place',1,'PhonePlace','PhoneBuild')+phone_wrap(pv(KITCHEN,'Kitchen seen from above',230)+h2('Places')+item('Kitchen','Soapy patch before the table',True)+item('Hospital','Tall load, doorway')+item('Library','Wide basket, two shelves')+h2('Workshop · wire it yourself')+item('Find the fault','Opens Wiring')+row(btn('Edit this place','ghost','flex:1')+link('Next →','PhoneBuild','primary','flex:1')))
def ph_rules():
    return phone_top('Rules',4,'PhoneWiring','PhonePredict')+phone_wrap(p('The top card that matches wins.')+rulecard(1,btn('Closer than ▾')+btn('front ▾')+btn('0.3 m'),btn('Stop ▾'),on=True)+rulecard(2,btn('At the goal ▾'),btn('Stop ▾'))+rulecard(3,span('Otherwise'),btn('Go to goal ▾')+btn('1.0 m/s'),last=True)+row(btn('+ Add rule','on','flex:1')+link('Next →','PhonePredict','primary','flex:1')))
def ph_predict():
    return phone_top('Predict',5,'PhoneRules','PhoneRun')+phone_wrap(pv(KITCHEN,'Tap the floor to place your pin',220,pill('Tap the floor to place your pin','left:8px;top:8px'))+banner('<b>Pin not placed yet.</b>','warn')+h2('What will happen?')+row(btn('Passes','ghost','flex:1')+btn('Crashes','ghost','flex:1'))+row(btn('Tips over','ghost','flex:1')+btn('Stops outside','ghost','flex:1'))+row(btn('Sure','on','flex:1')+btn('Not sure','ghost','flex:1'))+link('▶ Run simulation','PhoneRun')+link('Skip and run','PhoneRun','ghost'))
def ph_checks():
    return phone_top('Checks',7,'PhoneRun','PhoneChecks')+phone_wrap(bx(h2('How slippery is your floor?')+row(field('d1','Try 1 (cm)','65')+field('d2','Try 2 (cm)','67')+field('d3','Try 3 (cm)','70'))+banner('<b>Your grip: about 0.30</b>','ok')+btn('Use my floor','primary'))+bx(h2('Does it fit your doorway?')+field('g','Opening (cm)','60','')+banner('<b>It fits</b>, with 24 cm to spare.','ok'))+btn('Will your load tip it? ▾'))
def ph_build():
    return phone_top('Build',2,'PhonePlace','PhoneWiring')+phone_wrap(pv(ROBOT,'Your robot',270,pill('Small chassis · 9.5 kg','left:10px;top:10px'))+row(btn('Chassis','on')+btn('Wheels')+btn('Sensors')+btn('Load'),'flex-wrap:nowrap;overflow-x:auto')+item('Small chassis','40 × 36 cm · 5 kg',True,img=CHASSIS)+item('Large chassis','60 × 50 cm · 8 kg',img=CHASSIS)+item('Rover, 4 wheels','More grip',tag=later())+row(btn('Undo')+link('Next: Rules →','PhoneRules','primary','flex:1')))
def ph_wiring():
    def pins(names,sel=''): return row(''.join(btn(n,'primary' if n.split()[0]==sel else ('on' if '✓' in n else 'ghost'),'flex:1;padding:0 6px') for n in names),'gap:6px')
    body=banner('<b>chip p1 selected.</b> Now tap the pin to join it to.','warn')
    body+=bx(h2('Chip (Pico)')+pins(['power ✓','gnd ✓','3v3','p1'],'p1')+pins(['p2 ✓','p3 ✓','p4 ✓','p5']),'padding:12px;gap:8px')
    body+=bx(h2('Motor driver')+pins(['power ✓','gnd ✓','in1','in2 ✓'])+pins(['in3 ✓','in4 ✓','out1','out2']),'padding:12px;gap:8px')
    body+=row(btn('Battery ▾','ghost','flex:1')+btn('Motors ▾','ghost','flex:1')+btn('Sensor ▾','ghost','flex:1'))
    body+=row(btn('Wires (7) ▾','ghost','flex:1')+btn('Undo'))+btn('⏻ Switch on &amp; check','primary')
    return phone_top('Wiring',3,'PhoneBuild','PhoneRules')+phone_wrap(body)
def ph_run():
    return phone_top('Run',6,'PhonePredict','PhoneChecks')+phone_wrap(pv(RUN,'The robot slides into the table',250,pill('0.7 m/s · <span style="background:#b91c1c;border-radius:6px;padding:2px 6px">SLIDING</span>','left:8px;top:8px'))+row(btn('❚❚ Pause','primary','flex:1')+btn('Step')+btn('Restart')+btn('Ghost','on'))+banner('<b>Crashed into an obstacle or wall</b>','bad')+bx(p('<b>What happened:</b> Slid too far: started braking at 1 m/s with 0.26 m gap, but on grip 0.1 it needed 0.51 m to stop.',f'color:{c["ink"]};font-size:14px;line-height:21px')+link('Fix rule 1 → Rules','PhoneRules'),'padding:12px')+bx(spec('You guessed','Passes')+spec('It did','Crashed')+spec('Your pin','0.11 m away'),'padding:12px'))

boards={}; order=[]; notes={}
desk=[('Place','Place',place),('Build','Build robot',build),('Wiring','Wiring, before switching on',lambda:wiring(False)),('WiringCheck','Wiring, after switching on',lambda:wiring(True)),('Rules','Rules',rules),('Predict','Predict',predict),('Run','Run and result',run),('Checks','Reality checks',checks)]
phones=[('PhonePlace','Phone · Place',ph_place),('PhoneBuild','Phone · Build',ph_build),('PhoneWiring','Phone · Wiring',ph_wiring),('PhoneRules','Phone · Rules',ph_rules),('PhonePredict','Phone · Predict',ph_predict),('PhoneRun','Phone · Run',ph_run),('PhoneChecks','Phone · Checks',ph_checks)]
for theme in ['light','dark']:
    c=T[theme]; SUF='' if theme=='light' else '-dark'
    # phone step links stay on phone screens
    notes[f't-{theme}-d']={'x':0,'y':-240,'text':f'{theme.title()} · desktop','kind':'title1','maxW':6000,'page':theme}
    notes[f't-{theme}-p']={'x':0,'y':2320,'text':f'{theme.title()} · phone','kind':'title1','maxW':3200,'page':theme}
    for i,(name,title,fn) in enumerate(desk):
        fname='Main.dc.html' if (name=='Build' and theme=='light') else f(name)
        open('project/'+fname,'w',encoding='utf-8').write(doc(title,fn(),1440,1000))
        boards[fname]={'x':(i%4)*1520,'y':(i//4)*1120,'w':1440,'h':1000,'title':title,'page':theme,'expand':'fill','is_interactive':True}; order.append(fname)
    for i,(name,title,fn) in enumerate(phones):
        fname=f(name); open('project/'+fname,'w',encoding='utf-8').write(doc(title,fn(),390,900))
        boards[fname]={'x':i*470,'y':2560,'w':390,'h':900,'title':title,'page':theme,'expand':'fill','is_interactive':True}; order.append(fname)
json.dump({'v':3,'createdOnFiles':{'v':1,'at':datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')},'title':'RoboticsFlex redesign','launch':{'view':'canvas','page':'light'},'pages':[{'id':'light','name':'Light'},{'id':'dark','name':'Dark'}],'boards':boards,'order':order,'notes':notes,'designSystems':[]},open('project/canvas.json','w'),indent=1)
print(len(order))
