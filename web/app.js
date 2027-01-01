const root=document.documentElement, stack=document.querySelector('section'), promptBox=document.querySelector('aside'), panel=document.querySelector('main')
const icons={
    info:'M12 11v5m0-9v.2',success:'M8 12l3 3 5-6',error:'M9 9l6 6m0-6-6 6',
    warning:'M12 8v5m0 3v.1',dialog:'M3 4h18v13h-8l-5 4v-4H3z'
}
function el(tag,text,parent,cls=''){
    const node=document.createElement(tag)
    node.className=cls
    node.textContent=text??''
    parent.append(node)
    return node
}
function icon(parent,name){
    el('i','',parent).innerHTML='<svg viewBox="0 0 24 24">'+(name==='dialog'?'':name==='warning'?'<path d="M12 3 1.8 21h20.4z"/>':'<circle cx="12" cy="12" r="9"/>')+'<path d="'+icons[name]+'"/></svg>'
}
function notify(d,theme,id){
    const type=Object.hasOwn(theme.Colours,d.type)?d.type:'info'
    const card=el('article','',stack)
    card.id='n'+id
    const duration=d.duration||theme.Duration
    card.style.setProperty('--tone',theme.Colours[type])
    card.style.setProperty('--time',duration+'ms')
    icon(card,type)
    const body=el('div','',card)
    el('b',d.title||type.toUpperCase(),body)
    el('p',d.message,body)
    setTimeout(()=>card.remove(),duration)
}
let active,frame,keyAction,openChoices
function close(){
    openChoices?.hide()
    document.getElementById('composer')?.close()
    contextMenu.hide()
    cancelAnimationFrame(frame)
    active=keyAction=null
    panel.hidden=true
    panel.replaceChildren()
}
function finish(value,escape=false){
    const id=active
    close()
    fetch('https://'+GetParentResourceName()+'/result',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,value,escape})})
}
function contextAction(data){
    fetch('https://'+GetParentResourceName()+'/contextAction',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:active,...data})
    })
}
const contextMenu=createContextMenu(document.getElementById('menu'),{
    onClose:escape=>finish(false,escape),
    onBack:()=>contextAction({back:true}),
    onEditing:editing=>contextAction({editing}),
    onSelect:item=>{
        contextAction({key:item.key,value:item.value})
        if(item.closeOnSelect)close()
    },
    onLook:delta=>fetch('https://'+GetParentResourceName()+'/contextLook',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:active,...delta})
    })
})
// Both kinds of combobox share the same list. Mount it outside the scrollable
// dialog so expanding a field never moves the dialog or clips the options.
function updateSubmit(form){
    const submit=form.querySelector('.primary')
    if(submit)submit.disabled=!!form.querySelector('[role=combobox]:invalid,[role=combobox][aria-invalid=true]:enabled')
}
function choiceField(form,label,field,index,parent){
    const search=!!field.searchable
    const custom=search&&field.allowCustom===true
    const input=el(search?'input':'button','',label,search?'':'choiceTrigger')
    input.type=search?'text':'button'
    input.setAttribute('role','combobox')
    input.setAttribute('aria-label',field.label)
    input.setAttribute('aria-haspopup','listbox')
    input.setAttribute('aria-required',String(!!field.required))
    if(search){
        input.autocomplete='off'
        if(custom){
            if(field.pattern)input.pattern=field.pattern
            if(field.maxLength)input.maxLength=field.maxLength
        }
        input.placeholder=field.placeholder||''
        input.required=!!field.required
        input.setAttribute('aria-autocomplete','list')
        label.classList.add('searchable')
    }
    const text=search?null:el('span','',input)
    const list=document.createElement('div')
    list.className='choices'
    list.id='choices-'+index
    list.setAttribute('role','listbox')
    list.setAttribute('aria-label',field.label)
    input.setAttribute('aria-controls',list.id)
    const normal=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
    let options,selected,matches=[],cursor=-1
    const display=o=>custom||field.showValueOnly?o.value:!search||field.showLabelOnly||o.name===o.value?o.name:o.name+' ('+o.value+')'
    function position(){
        const box=input.getBoundingClientRect()
        const below=innerHeight-box.bottom-15,above=box.top-15
        const up=below<Math.min(200,list.scrollHeight+2)&&above>below
        list.style.left=box.left+'px'
        list.style.width=box.width+'px'
        list.style.maxHeight=Math.max(0,Math.min(200,innerHeight*.32,up?above:below))+'px'
        list.style.top=up?'auto':box.bottom+7+'px'
        list.style.bottom=up?innerHeight-box.top+7+'px':'auto'
    }
    function hide(){
        if(openChoices?.input===input)openChoices=null
        list.remove()
        input.setAttribute('aria-expanded','false')
        input.removeAttribute('aria-activedescendant')
    }
    function validate(message){
        if(search)input.setCustomValidity(custom?'':message)
        else input.setAttribute('aria-invalid',String(!!field.required&&!input.value))
        updateSubmit(form)
    }
    function choose(option,notify=true){
        selected=option
        if(search)input.value=option?display(option):''
        else{
            input.value=option?.value??''
            text.textContent=option?display(option):field.placeholder||'Select an option'
            input.title=text.textContent
        }
        hide()
        validate('')
        if(notify)input.dispatchEvent(new Event('change',{bubbles:true}))
    }
    function fill(initial){
        const source=field.optionsByValue?.[parent?.value]??field.options??[]
        options=Array.from(source,item=>{
            const name=String(item.label??item),value=String(item.value??item)
            return {name,value,search:normal(name+' '+value+' '+(item.keywords||''))}
        })
        if(search)options.sort((a,b)=>a.name.localeCompare(b.name)||a.value.localeCompare(b.value))
        const current=initial&&field.value!=null?options.find(o=>o.value===String(field.value)):null
        choose(current||(search?null:options[0]),!initial)
        if(initial&&custom&&!current&&field.value!=null)input.value=field.value
    }
    function append(){
        const end=Math.min(matches.length,list.children.length+60)
        for(let i=list.children.length;i<end;i++){
            const option=matches[i]
            const row=el('div','',list)
            row.id=list.id+'-'+i
            row.setAttribute('role','option')
            el('span',field.showValueOnly?option.value:option.name,row)
            if(search&&!field.showValueOnly&&!field.showLabelOnly&&option.name!==option.value)el('small',option.value,row)
            row.onclick=()=>choose(option)
        }
    }
    function highlight(i){
        list.children[cursor]?.setAttribute('aria-selected','false')
        cursor=i
        if(i<0)return
        while(i>=list.children.length&&i<matches.length)append()
        const row=list.children[i]
        row.setAttribute('aria-selected','true')
        input.setAttribute('aria-activedescendant',row.id)
        if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop
        else if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)
            list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight
    }
    function filter(){
        const query=selected||!search?'':normal(input.value)
        if(query.length<(field.minSearch||0)){
            matches=[]
            cursor=-1
            hide()
            validate(!selected&&input.value?field.invalid||'Select an option.':'')
            return
        }
        const terms=query.split(/\s+/)
        matches=query?options.filter(o=>terms.every(t=>o.search.includes(t))):options
        const exact=query&&matches.find(o=>normal(o.value)===query)
        if(exact)matches=[exact,...matches.filter(o=>o!==exact)]
        validate(!selected&&!exact&&(input.value||field.required)?field.invalid||'Select an option.':'')
        openChoices?.hide()
        if(custom&&!matches.length)return
        list.replaceChildren()
        cursor=-1
        append()
        if(!matches.length)el('p',field.empty||'No results.',list)
        document.body.append(list)
        openChoices={input,hide,position}
        input.setAttribute('aria-expanded','true')
        position()
        list.scrollTop=0
        highlight(selected?matches.indexOf(selected):matches.length?0:-1)
    }
    list.onscroll=()=>{
        if(list.scrollTop+list.clientHeight>=list.scrollHeight-40)append()
    }
    list.onmousedown=e=>e.preventDefault()
    input.onblur=hide
    input.onclick=()=>{
        if(list.isConnected&&!search)return hide()
        input.focus()
        filter()
        if(search)input.select()
    }
    if(search){
        input.onfocus=()=>input.select()
        input.oninput=()=>{selected=null;filter()}
    }
    let typed='',lastKey=0
    input.onkeydown=e=>{
        const open=list.isConnected
        if(e.key==='Escape'&&open){
            e.stopPropagation()
            e.preventDefault()
            hide()
        }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            if(!open)filter()
            else if(matches.length)highlight(Math.max(0,Math.min(matches.length-1,cursor+(e.key==='ArrowDown'?1:-1))))
        }else if(open&&(e.key==='Enter'||(!search&&e.key===' '))){
            e.preventDefault()
            if(cursor>=0)choose(matches[cursor])
        }else if(!search&&open&&(e.key==='Home'||e.key==='End')&&matches.length){
            e.preventDefault()
            highlight(e.key==='Home'?0:matches.length-1)
        }else if(!search&&e.key.length===1&&e.key!==' '&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
            e.preventDefault()
            typed=(e.timeStamp-lastKey<700?typed:'')+normal(e.key)
            lastKey=e.timeStamp
            const i=options.findIndex(o=>normal(o.name).startsWith(typed))
            if(i>=0)open?highlight(i):choose(options[i])
        }
    }
    fill(true)
    if(parent&&field.optionsByValue)parent.addEventListener('change',()=>fill(false))
    if(!search){input.resetChoice=()=>choose(options[0],false);return input}
    return {focus:()=>input.focus(),addEventListener:(...args)=>input.addEventListener(...args),
        get value(){return custom?input.value:selected?.value??(input.value?matches[0]?.value:'')}}
}
panel.addEventListener('scroll',()=>openChoices?.hide())
window.addEventListener('resize',()=>openChoices?.position())

function permissionEditor(form,fields,t){
    panel.classList.add('permissions')
    const inputs=[]
    function group(parent,field,options){
        const row=el('div','',parent,'permissionRow')
        el('strong',field.label,row)
        const choices=el('div','',row,'segments')
        choices.setAttribute('role','radiogroup')
        choices.setAttribute('aria-label',field.label)
        const radios=options.map(option=>{
            const label=el('label','',choices)
            const radio=el('input','',label)
            radio.type='radio'
            radio.name='choice'+inputs.length
            radio.value=option.value
            radio.checked=option.value===field.value
            el('span',option.label,label)
            return radio
        })
        const current=()=>radios.find(r=>r.checked)
        inputs.push({focus:()=>current()?.focus(),get value(){return current()?.value}})
        return row
    }
    const [role,...permissions]=fields
    const roles=group(form,role,role.options)
    roles.classList.add('roleRow')
    if(!permissions.length)return inputs

    const toolbar=el('div','',form,'permissionSearch')
    const search=el('input','',toolbar)
    search.type='search'
    search.placeholder=t.search
    search.setAttribute('aria-label',t.search)
    search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
    const count=el('output','',toolbar)
    const list=el('div','',form,'permissionList')
    const rows=permissions.map(field=>{
        const row=group(list,field,[{value:'inherit',label:t.inherit},
            {value:'true',label:t.allow},{value:'false',label:t.deny}])
        const inherited=row.querySelector('span')
        const update=()=>{
            const allowed=field.defaults[inputs[0].value]
            inherited.textContent=t.inherit+' ('+(allowed?t.allow:t.deny)+')'
        }
        roles.addEventListener('change',update)
        update()
        return row
    })
    const empty=el('p',t.empty,list)
    search.oninput=()=>{
        const query=search.value.trim().toLowerCase()
        let visible=0
        rows.forEach((row,i)=>{
            row.hidden=!permissions[i].label.toLowerCase().includes(query)
            if(!row.hidden)visible++
        })
        empty.hidden=visible>0
        count.value=visible+' / '+rows.length
        list.scrollTop=0
    }
    search.oninput()
    return inputs
}
function dialogHeading(d){
    el('h2',d.title,panel)
    if(d.message)el('p',d.message,panel)
    if(Array.isArray(d.details)&&d.details.length){
        const list=el('dl','',panel,'dialogDetails')
        for(const detail of d.details){
            el('dt',detail.label,list)
            const value=el('dd',detail.value,list)
            if(Number.isFinite(detail.percent)){
                const meter=el('meter','',value)
                meter.max=100
                meter.value=detail.percent
                meter.low=20
                meter.high=45
                meter.optimum=100
                value.prepend(meter)
            }
        }
    }
}
function dialog(d,kind){
    if(kind==='alert')icon(panel,'dialog')
    dialogHeading(d)
    const form=el('form','',panel)
    const inputs=d.permissionEditor?permissionEditor(form,d.fields,d.permissionEditor):[]
    let row
    for(const f of d.permissionEditor?[]:d.fields||[]){
        if(!f.row)row=null
        else if(row?.dataset.row!==f.row){
            row=el('div','',form,'fieldRow')
            row.dataset.row=f.row
        }
        if(f.type==='color'){
            inputs.push(colourPicker(row||form,f,d.title))
            continue
        }
        const label=el('label','',row||form,f.type==='checkbox'?'check':'')
        const caption=el('span',f.label,label)
        if(f.required)el('b',' *',caption,'required')
        let node
        if(f.options||f.searchable){
            node=choiceField(form,label,f,inputs.length,inputs[f.dependsOn-1])
        }else{
            node=el('input','',label)
            node.type=f.type||'text'
            if(node.type==='checkbox')node.checked=f.checked??f.value===true
            for(const k of ['required','min','max','placeholder','value','step','maxLength','pattern','inputMode']){
                if(f[k]!=null)node[k]=f[k]
            }
        }
        if(f.visibleWhen){
            const parent=inputs[f.visibleWhen.field-1]
            const update=()=>{node.disabled=label.hidden=parent.value!==f.visibleWhen.value;updateSubmit(form)}
            parent.addEventListener('change',update)
            update()
        }
        if(Array.isArray(f.presets)&&f.presets.length){
            const picker=choiceField(form,form,{label:f.presetLabel,
                options:[{label:f.presetLabel,value:''},...f.presets]},'preset-'+inputs.length)
            picker.onchange=()=>{
                if(!picker.value)return
                node.value=picker.value
                node.focus()
            }
            node.addEventListener('input',()=>picker.resetChoice())
        }
        if(node.type==='date')datePicker(label,node,inputs.length)
        inputs.push(node)
    }
    const actions=el('footer','',form)
    if(d.cancel!==false){
        const cancel=el('button',d.cancel||'Cancel',actions)
        cancel.type='button'
        cancel.onclick=()=>finish(false)
    }
    const submit=el('button',d.confirm||'Confirm',actions,'primary')
    updateSubmit(form)
    form.onsubmit=e=>{e.preventDefault();finish(kind==='alert'||inputs.map(i=>i.type==='checkbox'?i.checked:i.type==='number'?i.valueAsNumber:i.value))}
    inputs[0]?.focus()
}
function menu(d,kind){
    if(kind==='list'&&d.centered){
        panel.className='input centeredMenu'
        dialogHeading(d)
    }else el('h2',d.title||'Menu',panel)
    const items=d.items||[]
    for(const [index,v] of items.entries()){
        const btn=el('button','',panel,kind==='radial'?'':'option')
        btn.disabled=v.disabled===true
        const text=el('span',v.label,btn)
        if(v.description)el('small',v.description,text)
        if(kind==='radial'){
            const angle=2*Math.PI*index/items.length
            btn.style.transform='translate('+12*Math.sin(angle)+'rem,'+(-12*Math.cos(angle))+'rem)'
        }
        let choice=0
        if(kind==='list'&&v.values?.length){
            const selector=el('span','',btn)
            const pick=n=>{choice=(n+v.values.length)%v.values.length;selector.textContent='‹  '+v.values[choice]+'  ›'}
            pick(0)
            selector.onclick=e=>{e.stopPropagation();pick(choice+(e.offsetX<selector.offsetWidth/2?-1:1))}
            btn.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')pick(choice+(e.key==='ArrowRight'?1:-1))}
        }
        btn.onclick=()=>finish(kind==='list'?{id:v.id,value:v.values?.[choice]}:v.id)
    }
    if(kind!=='radial')el('button',d.cancel||'Close',el('footer','',panel)).onclick=()=>finish(false)
}
function timed(d,kind,theme){
    const skill=kind==='skill',circle=kind==='circle'
    el('h2',d.label||d.title||(skill?'Skill check':'Working'),panel)
    const track=el('div','',panel,circle?'ring':'track')
    const fill=circle?track:el('div','',track)
    const start=performance.now(),duration=Math.max(100,d.duration||theme.Duration)
    const left=20+Math.random()*50,width=({easy:25,medium:15,hard:8})[d.difficulty]||15
    const key=(d.key||'E').toUpperCase()
    if(skill){
        track.style.background='linear-gradient(90deg,var(--track) '+left+'%,var(--accent) '+left+'% '+(left+width)+'%,var(--track) '+(left+width)+'%)'
        el('p','Press '+key+' in the highlighted area',panel)
    }
    function tick(){
        const pct=Math.min(100,100*(performance.now()-start)/duration)
        if(skill){
            fill.style.left=pct+'%'
            keyAction=k=>{if(k===key)finish(pct>=left&&pct<=left+width)}
        }else if(circle){
            fill.style.setProperty('--pct',pct+'%')
            fill.textContent=Math.floor(pct)+'%'
        }else fill.style.width=pct+'%'
        if(pct>=100)finish(!skill)
        else frame=requestAnimationFrame(tick)
    }
    tick()
}
window.onkeydown=e=>{
    if(!active||e.repeat)return
    if(e.key==='Escape')finish(false,true)
    else keyAction?.(e.key.toUpperCase())
}
window.onmessage=({data:{kind,data:d,id,theme}})=>{
    if(!theme)return
    root.style.setProperty('--accent',theme.Accent)
    stack.className=theme.Position
    if(kind==='position'||kind==='announcement')return overlay(kind,d)
    if(kind==='copy'){
        const field=el('textarea',d.value,document.body)
        field.select()
        const copied=document.execCommand('copy')
        field.remove()
        document.getElementById('copyResult')?.remove()
        el('small',copied?d.label:d.value,contextMenu.items).id='copyResult'
        return
    }
    if(kind==='notify')return notify(d,theme,id)
    if(kind==='dismiss')return document.getElementById('n'+id)?.remove()
    if(kind==='hide'){promptBox.hidden=true;return}
    if(kind==='prompt'){
        promptBox.hidden=false
        promptBox.replaceChildren()
        if(d.key)el('kbd',d.key,promptBox)
        el('b',d.text,promptBox)
        return
    }
    if(kind==='contextPage' && active){
        active=id
        return contextMenu.open(d,d,true)
    }
    if(kind==='close'){if(id===active)close();return}
    close()
    active=id
    if(kind==='composer')return composeAnnouncement(d,result=>{if(active===id)finish(result)})
    if(kind==='context'||kind==='contextPage')return contextMenu.open(d,d)
    panel.hidden=false
    panel.className=kind
    if(['alert','input'].includes(kind))dialog(d,kind)
    else if(['list','radial'].includes(kind))menu(d,kind)
    else timed(d,kind,theme)
}
