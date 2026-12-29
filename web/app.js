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
let active,frame,keyAction
function close(){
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
function searchableField(form,label,field,index){
    const input=el('input','',label)
    input.type='text'
    input.autocomplete='off'
    input.placeholder=field.placeholder||''
    input.required=!!field.required
    input.setAttribute('role','combobox')
    input.setAttribute('aria-autocomplete','list')
    label.classList.add('searchable')
    const list=el('div','',form,'choices')
    list.id='choices-'+index
    list.setAttribute('role','listbox')
    input.setAttribute('aria-controls',list.id)
    const normal=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
    const options=Array.from(field.options||[],item=>{
        const name=String(item.label??item),value=String(item.value??item)
        return {name,value,search:normal(name+' '+value)}
    }).sort((a,b)=>a.name.localeCompare(b.name)||a.value.localeCompare(b.value))
    let selected=options.find(o=>o.value===field.value),matches=[],cursor=-1
    const display=o=>field.showValueOnly?o.value:o.name===o.value?o.name:o.name+' ('+o.value+')'
    if(selected)input.value=display(selected)

    function expand(open){
        list.hidden=!open
        input.setAttribute('aria-expanded',String(open))
        if(!open)input.removeAttribute('aria-activedescendant')
    }
    function validate(message){
        input.setCustomValidity(message)
        const submit=form.querySelector('.primary')
        if(submit)submit.disabled=!!form.querySelector('[role=combobox]:invalid')
    }
    function choose(option){
        selected=option
        input.value=display(option)
        validate('')
        expand(false)
    }
    function append(){
        const end=Math.min(matches.length,list.children.length+60)
        for(let i=list.children.length;i<end;i++){
            const option=matches[i]
            const row=el('div','',list)
            row.id=list.id+'-'+i
            row.setAttribute('role','option')
            el('span',field.showValueOnly?option.value:option.name,row)
            if(!field.showValueOnly && option.name!==option.value)el('small',option.value,row)
            row.onclick=()=>choose(option)
        }
    }
    function highlight(i){
        list.children[cursor]?.setAttribute('aria-selected','false')
        cursor=i
        if(i<0)return
        while(i>=list.children.length && i<matches.length)append()
        const row=list.children[i]
        row.setAttribute('aria-selected','true')
        input.setAttribute('aria-activedescendant',row.id)
        row.scrollIntoView({block:'nearest'})
    }
    function filter(){
        const query=selected?'':normal(input.value)
        if(query.length < (field.minSearch||0)){
            matches=[]
            cursor=-1
            list.replaceChildren()
            expand(false)
            validate(!selected && input.value ? field.invalid||'Select an option.' : '')
            return
        }
        const terms=query.split(/\s+/)
        matches=query?options.filter(o=>terms.every(t=>o.search.includes(t))):options
        const exact=query && matches.find(o=>normal(o.value)===query)
        if(exact)matches=[exact,...matches.filter(o=>o!==exact)]
        validate(!selected && !exact && (input.value||field.required)
            ? field.invalid||'Select an option.' : '')
        list.replaceChildren()
        expand(true)
        cursor=-1
        append()
        if(!matches.length)el('p',field.empty||'No results.',list)
        list.scrollTop=0
        highlight(selected?matches.indexOf(selected):matches.length?0:-1)
    }
    list.onscroll=()=>{
        if(list.scrollTop+list.clientHeight>=list.scrollHeight-40)append()
    }
    list.onmousedown=e=>e.preventDefault()
    input.onfocus=()=>input.select()
    input.onclick=()=>{if(list.hidden){filter();input.select()}}
    input.oninput=()=>{selected=null;filter()}
    input.onkeydown=e=>{
        if(e.key==='Escape'&&!list.hidden){
            e.stopPropagation()
            e.preventDefault()
            expand(false)
        }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            if(list.hidden)filter()
            else if(matches.length)highlight(Math.max(0,Math.min(matches.length-1,cursor+(e.key==='ArrowDown'?1:-1))))
        }else if(e.key==='Enter'&&!list.hidden&&cursor>=0){
            e.preventDefault()
            choose(matches[cursor])
        }
    }
    expand(false)
    return {focus:()=>input.focus(),get value(){return selected?.value??(input.value ? matches[0]?.value : '')}}
}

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
function dialog(d,kind){
    if(kind==='alert')icon(panel,'dialog')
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
        if(f.searchable){
            inputs.push(searchableField(row||form,label,f,inputs.length))
            continue
        }
        const node=el(f.options?'select':'input','',label)
        if(f.options){
            const fill=options=>{
                node.replaceChildren()
                for(const item of options){
                    const option=el('option',item.label??item,node)
                    option.value=item.value??item
                }
            }
            // A dependent select follows an earlier field and resets to its first choice.
            const parent=inputs[f.dependsOn-1]
            if(parent && f.optionsByValue){
                const update=()=>fill(f.optionsByValue[parent.value]??f.options)
                parent.addEventListener('change',update)
                update()
            }else fill(f.options)
        }else node.type=f.type||'text'
        if(node.type==='checkbox')node.checked=f.checked??f.value===true
        for(const k of ['required','min','max','placeholder','value','step','maxLength','pattern']){
            if(f[k]!=null)node[k]=f[k]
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
    submit.disabled=!!form.querySelector('[role=combobox]:invalid')
    form.onsubmit=e=>{e.preventDefault();finish(kind==='alert'||inputs.map(i=>i.type==='checkbox'?i.checked:i.type==='number'?i.valueAsNumber:i.value))}
    inputs[0]?.focus()
}
function menu(d,kind){
    el('h2',d.title||'Menu',panel)
    const items=d.items||[]
    for(const [index,v] of items.entries()){
        const btn=el('button','',panel,kind==='radial'?'':'option')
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
    if(kind!=='radial')el('button','Close',el('footer','',panel)).onclick=()=>finish(false)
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
