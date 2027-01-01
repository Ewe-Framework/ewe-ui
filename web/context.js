function node(tag, parent, content, style) {
    const el = document.createElement(tag)
    if (content != null) el.textContent = content
    if (style) el.className = style
    parent.append(el)
    return el
}

function gridButton(grid,label,selected,run) {
    const cell=node('button',grid)
    cell.title=label
    cell.setAttribute('aria-label',label)
    cell.setAttribute('aria-pressed',String(selected))
    cell.onclick=run
    return cell
}

// Both live pages and nested menu trees use this renderer.
function createContextMenu(host,{onClose,onLook,onBack,onSelect,onEditing}) {
    host.innerHTML=`
    <header>
        <button id="back"><i>&#57416;</i></button>
        <i id="badge">&#57855;</i>
        <div><small id="context"></small><h1 id="heading"></h1></div>
        <button id="close"><i>&#57778;</i></button>
    </header>
    <div id="items"></div>
    <footer><kbd>RMB</kbd><span id="look"></span><kbd>Esc</kbd><span id="exit"></span></footer>
    `
    const $=id=>host.querySelector('#'+id)
    const items=$('items')
    const stack=[]
    const current=()=>stack.at(-1)
    const glyph=icon=>String.fromCodePoint(Number.isInteger(icon)&&icon>=0&&icon<=0x10ffff ? icon : 57621)
    let labels

    function row({label,icon,description,value,disabled,next,colour},run){
        const el=node('button',items)
        if(icon!=null)node('i',el,glyph(icon))
        const name=node('span',el,label,'name')
        name.title=label
        if(description)node('small',name,description)
        if(value!=null && value!==''){
            const display=typeof value==='boolean'?(value?labels.enabled:labels.disabled):value
            const status=node('small',el,display)
            if(display===labels.enabled || display===labels.disabled)
                status.className=display===labels.enabled?'enabled':'disabled'
        }
        if(next)node('i',el,glyph(57455),'arrow')
        if(colour!=null)preview(el,colour)
        el.disabled=!!disabled
        el.onclick=run
        return el
    }

    function preview(row,colour){
        const status=row.querySelector(':scope > small')
        const chip=node('span',row,null,'chip')
        if(typeof colour==='string' && /^#[0-9a-f]{6}$/i.test(colour))chip.style.background=colour
        row.insertBefore(chip,status||row.querySelector('.arrow'))
        row.classList.add('colourRow')
        if(status)status.title=status.textContent
    }

    function stepper({label,icon,min,max,value,step=1,disabled,description,keepInvalid},change) {
        const row=node('div',items,null,'stepper')
        if(icon!=null)node('i',row,glyph(icon))
        const name=node('span',row,label,'name')
        name.title=label
        if(description)node('small',name,description)
        if(disabled)row.classList.add('inactive')
        const less=node('button',row)
        const field=node('input',row)
        const more=node('button',row)
        Object.assign(field,{type:'number',min,max,step,required:true,disabled:!!disabled})
        field.setAttribute('aria-label',label)
        field.title=min+' ... '+max
        if (max>9999) field.className='wide'
        function limits() {
            const n=field.validity.valid ? field.valueAsNumber : value
            less.disabled=disabled||n<=min
            more.disabled=disabled||n+step>max+1e-9
        }
        field.addEventListener('input',limits)
        function display() {
            field.value=value
            limits()
        }
        function commit(next) {
            const changed=field.validity.valid && Number.isFinite(next) && next>=min && next<=max && next!==value
            if (changed) value=next
            display()
            if (changed) change(value)
        }
        for (const [btn,direction] of [[less,-1],[more,1]]) {
            node('i',btn,String.fromCodePoint(57455))
            btn.setAttribute('aria-label',(direction<0 ? labels.decrease : labels.increase)+' '+label)
            btn.onmousedown=e=>e.preventDefault()
            btn.onclick=()=>{
                if(!field.validity.valid)display()
                if(direction<0)field.stepDown()
                else field.stepUp()
                field.dispatchEvent(new Event('input'))
                if (document.activeElement===field) field.blur()
                else commit(field.valueAsNumber)
            }
        }
        field.onfocus=()=>{
            onEditing(true)
            field.select()
        }
        field.onblur=()=>{
            onEditing(false)
            if (row.isConnected && (field.validity.valid || !keepInvalid)) commit(field.valueAsNumber)
        }
        display()
        return field
    }

    function heading(title,subtitle){
        $('heading').textContent=title
        $('context').textContent=subtitle||''
        $('context').hidden=!subtitle
    }

    function selectionGrid(page){
        const palette=page.mode==='palette'
        const optionText=option=>option.label??(palette?'#'+option.value:String(option.value))
        const selected=()=>page.options.find(option=>option.value===page.value)
        const caption=node('div',items,null,'paintCaption')
        caption.hidden=!palette && !page.caption
        node('span',caption,page.caption||page.label)
        const code=node('strong',caption)
        const reset=()=>{code.textContent=page.display??(selected()?optionText(selected()):'')}
        reset()
        const grid=node('div',items,null,palette?'grid swatches':'choiceGrid')
        grid.style.gridTemplateColumns='repeat('+page.columns+',minmax(0,1fr))'
        const buttons=[]
        function highlight(){
            buttons.forEach((button,index)=>{
                const active=page.options[index].value===page.value
                button.setAttribute('aria-pressed',String(active))
                button.querySelector('.tick')?.remove()
                if(active&&!palette)node('i',button,glyph(57452),'tick')
            })
            reset()
        }
        for(const option of page.options){
            const label=optionText(option)
            const cell=gridButton(grid,label,false,()=>{
                if(option.value===page.value)return
                page.value=option.value
                delete page.display
                highlight()
                onSelect(page)
            })
            buttons.push(cell)
            cell.disabled=!!(option.disabled||page.disabled)
            if(palette){
                cell.style.setProperty('--swatch',option.colour)
            }else{
                if(option.icon!=null)node('i',cell,glyph(option.icon))
                if(option.colour!=null){
                    const chip=node('span',cell,null,'chip')
                    if(option.colour)chip.style.background=option.colour
                }
                if(option.label!=null||option.icon==null)node('span',cell,label,'name')
                else cell.classList.add('iconOnly')
            }
            cell.onmouseenter=()=>{code.textContent=label}
        }
        grid.onmouseleave=reset
        highlight()
    }

    const isGrid=item=>item.mode==='grid'||item.mode==='palette'
    function render(){
        const {page,scroll}=current()
        const root=stack.length===1&&!page.hasBack
        $('back').hidden=root
        $('badge').hidden=!root
        items.replaceChildren()
        const parent=stack.at(-2)?.page
        heading(page.title||page.label||'Menu',page.subtitle||parent?.title||parent?.label)
        if(isGrid(page))selectionGrid(page)
        else for(const item of Array.isArray(page.items)?page.items:[]){
            if(item.mode==='text'){
                if(item.title){
                    const card=node('article',items,null,'recordCard')
                    node('strong',card,item.title)
                    node('div',card,item.label)
                    if(item.description)node('small',card,item.description)
                }else node('small',items,item.label,item.centerVertically?'record middle':'record')
                continue
            }
            if(isGrid(item)){
                const selected=item.options.find(option=>option.value===item.value)
                const value=item.display??selected?.label??(selected?(item.mode==='palette'?'#':'')+selected.value:'')
                row({...item,value,colour:selected?.colour??item.colour,next:item.arrow??true},()=>push(item))
                continue
            }
            if(item.mode==='number'){
                stepper(item,value=>{
                    item.value=value
                    onSelect(item)
                })
                continue
            }
            const nested=Array.isArray(item.items)
            const button=row({...item,next:item.arrow??nested},()=>{
                if(nested)return push(item)
                if(item.mode==='toggle'){
                    item.value=!item.value
                    const status=button.querySelector(':scope > small')
                    status.textContent=item.value?labels.enabled:labels.disabled
                    status.className=item.value?'enabled':'disabled'
                    button.setAttribute('aria-pressed',item.value)
                }
                onSelect(item)
            })
            if(item.requiresValid){
                const validate=()=>{button.disabled=!!item.disabled||!!items.querySelector('input:invalid')}
                items.querySelectorAll('input').forEach(field=>field.addEventListener('input',validate))
                validate()
            }
            if(item.mode==='toggle')button.setAttribute('aria-pressed',item.value)
        }
        items.scrollTop=scroll||0
        if(isGrid(page)&&!scroll)items.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
    }

    function push(page,data){
        if(current())current().scroll=items.scrollTop
        stack.push({page,scroll:0,...data})
        render()
    }

    function back(){
        if(stack.length<2)return onBack()
        stack.pop()
        render()
    }

    let offsets=[]
    function open(page,options={},refresh=false){
        const anchor=options.anchor
        host.classList.toggle('anchored',!!anchor)
        host.style.left=host.style.top=''
        if(!refresh)offsets=[]
        else if(current())offsets[current().page.depth]=items.scrollTop
        if(Number.isInteger(page.depth)&&page.depth>=0&&page.depth<256)offsets.length=page.depth+1
        host.style.setProperty('--accent',page.accent||'inherit')
        labels={increase:'Increase',decrease:'Decrease',back:'Back',close:'Close',look:'Hold to look around',enabled:'Enabled',disabled:'Disabled',...options.labels}
        $('badge').textContent=glyph(options.icon)
        $('back').title=labels.back
        $('close').title=labels.close
        $('look').textContent=labels.look
        $('exit').textContent=labels.close
        host.hidden=false
        stack.length=0
        push(page,{scroll:offsets[page.depth]||0})
        if(anchor){
            const x=anchor.x*innerWidth,y=anchor.y*innerHeight
            host.style.left=Math.max(8,Math.min(x,innerWidth-host.offsetWidth-8))+'px'
            host.style.top=Math.max(8,Math.min(y,innerHeight-host.offsetHeight-8))+'px'
        }
    }

    function hide(){
        host.hidden=true
        stopLook()
        items.replaceChildren()
        stack.length=0
    }
    items.onscroll=()=>{if(current())current().scroll=items.scrollTop}
    $('back').onclick=back
    $('close').onclick=()=>onClose(false)

    // Keep focus throughout a right drag, including when the pointer crosses a menu row.
    let drag
    function flushLook() {
        if (!drag) return
        const {dx,dy}=drag
        drag.frame=0
        drag.dx=drag.dy=0
        if (dx || dy) {
            onLook({dx,dy,start:!drag.started})
            drag.started=true
        }
    }
    function stopLook() {
        if (!drag) return
        cancelAnimationFrame(drag.frame)
        if (!host.hidden) flushLook()
        drag=null
        document.documentElement.classList.remove('looking')
        if (document.pointerLockElement) document.exitPointerLock()
    }
    document.addEventListener('mousedown',event=>{
        if (host.hidden || drag) return
        if(host.classList.contains('anchored')){
            if(!host.contains(event.target))onClose(false)
            return
        }
        if (event.button!==2) return
        event.preventDefault()
        document.activeElement?.blur()
        drag={x:event.clientX,y:event.clientY,dx:0,dy:0,frame:0}
        document.documentElement.classList.add('looking')
        // Embedded browsers without pointer lock still deliver ordinary mouse drags.
        document.body.requestPointerLock?.()?.catch(()=>{})
    })
    document.addEventListener('pointerlockchange',()=>{
        if (document.pointerLockElement && !drag) document.exitPointerLock()
        else if (!document.pointerLockElement && drag) stopLook()
    })
    window.addEventListener('mousemove',event=>{
        if (!drag) return
        const locked=document.pointerLockElement
        drag.dx+=locked ? event.movementX : event.clientX-drag.x
        drag.dy+=locked ? event.movementY : event.clientY-drag.y
        drag.x=event.clientX
        drag.y=event.clientY
        if (!drag.frame) drag.frame=requestAnimationFrame(flushLook)
    })
    window.addEventListener('mouseup',event=>{if (event.button===2) stopLook()})
    window.addEventListener('blur',stopLook)
    document.addEventListener('contextmenu',event=>{if(!host.hidden)event.preventDefault()})
    document.addEventListener('keydown',event=>{
        if (host.hidden) return
        if (event.target instanceof HTMLInputElement && event.key!=='Escape') {
            if (event.key==='Enter') event.target.blur()
            return
        }
        event.stopPropagation()
        // Prevent browser focus, scrolling and button activation while keys go to the game.
        event.preventDefault()
        if (event.key==='Escape' && !event.repeat) {
            if (event.target instanceof HTMLInputElement) event.target.blur()
            if(!host.hidden)onClose(true)
        }
    })

    return {open,hide,items}
}
