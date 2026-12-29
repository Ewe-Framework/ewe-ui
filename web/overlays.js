// Send plain text with a four-bit style mask per code point. Never transmit editor HTML.
const formatCommands=['bold','italic','underline','strikeThrough']
function readMessage(editor){
    let message='',styles=''
    function append(value,mask){
        message+=value
        styles+=mask.toString(16).repeat(Array.from(value).length)
    }
    function visit(parent,mask){
        for(const child of parent.childNodes){
            if(child.nodeType===Node.TEXT_NODE){
                append(child.data.replace(/[\x00-\x09\x0b-\x1f\x7f\u00a0]/g,' '),mask)
            }else if(child.nodeName==='BR'){
                append('\n',0)
            }else if(child.nodeType===Node.ELEMENT_NODE){
                if(child.matches('div,p')){
                    if(child.previousSibling)append('\n',0)
                    // Chromium inserts a placeholder break in empty pasted paragraphs.
                    if(!child.textContent && child.querySelectorAll('br').length===1)continue
                }
                const style=getComputedStyle(child)
                let flags=Number(style.fontWeight)>=600?1:0
                if(style.fontStyle==='italic')flags|=2
                if(style.textDecorationLine.includes('underline'))flags|=4
                if(style.textDecorationLine.includes('line-through'))flags|=8
                visit(child,flags|(mask&12))
            }
        }
    }
    visit(editor,0)
    const start=Array.from(message).findIndex(c=>c.trim())
    message=message.trim()
    return {message,styles:styles.slice(start,start+Array.from(message).length)}
}

function renderMessage(parent,{message='',styles=''}){
    parent.replaceChildren()
    const chars=Array.from(message)
    for(let i=0;i<chars.length;){
        let end=i+1
        while(end<chars.length && styles[end]===styles[i])end++
        let target=parent
        const mask=parseInt(styles[i],16)
        for(const [bit,tag] of [[1,'strong'],[2,'em'],[4,'u'],[8,'s']]){
            if(mask&bit)target=node(tag,target)
        }
        target.append(chars.slice(i,end).join(''))
        i=end
    }
}

function banner(parent,data) {
    const card=node('div',parent,null,'broadcast '+data.level)
    node('i',card,String.fromCodePoint(data.icon))
    const content=node('div',card)
    const header=node('div',content,null,'broadcastTitle')
    node('strong',header,data.title)
    renderMessage(node('p',content),data)
    return card
}

function composeAnnouncement(state,complete) {
    const text=state.locale
    let result=false
    const modal=node('dialog',document.body)
    modal.id='composer'
    modal.setAttribute('aria-labelledby','composerHeading')
    node('h2',modal,text.ANNOUNCEMENTS).id='composerHeading'
    const body=node('div',modal,null,'composeBody ewe-scroll')
    const settings=node('div',body,null,'announcementSettings')
    const titleField=node('div',settings)
    const titleLabel=node('label',titleField,text.ANNOUNCEMENT_TITLE)
    const title=node('input',titleField)
    title.id=titleLabel.htmlFor='announcementTitle'
    title.maxLength=64
    title.placeholder=text.ANNOUNCEMENTS

    const timerField=node('div',settings)
    const timerLabel=node('label',timerField,text.ANNOUNCEMENT_DURATION)
    const timer=node('input',timerField)
    timer.id=timerLabel.htmlFor='announcementDuration'
    timer.type='number'
    timer.min=1
    timer.max=state.maxAnnouncementDuration/1000
    timer.step=1
    timer.required=true
    timer.value=state.announcementDuration/1000

    const label=node('label',body,text.MESSAGE)
    label.id='messageLabel'
    const count=node('span',label)
    const box=node('div',body,null,'messageBox')
    const toolbar=node('div',box,null,'formatBar')
    const message=node('div',box)
    message.id='announcementMessage'
    message.classList.add('ewe-scroll')
    message.contentEditable='true'
    message.setAttribute('role','textbox')
    message.setAttribute('aria-multiline','true')
    message.setAttribute('aria-labelledby',label.id)
    message.autofocus=true
    label.onclick=()=>message.focus()
    const names=[text.BOLD,text.ITALIC,text.UNDERLINE,text.STRIKE]
    const buttons=formatCommands.map((command,i)=>{
        const button=node('button',toolbar,'BIUS'[i])
        button.title=names[i]
        button.setAttribute('aria-label',names[i])
        button.onmousedown=e=>e.preventDefault()
        button.onclick=()=>{
            message.focus()
            document.execCommand(command)
            preview()
            syncToolbar()
        }
        return button
    })
    function syncToolbar(){
        if(document.activeElement!==message)return
        buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(document.queryCommandState(formatCommands[i]))))
    }
    document.addEventListener('selectionchange',syncToolbar)
    message.onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing){
            e.preventDefault()
            document.execCommand('insertLineBreak')
        }
    }
    message.onpaste=e=>{
        e.preventDefault()
        document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))
    }
    message.ondrop=e=>e.preventDefault()

    const icons=state.announcementIcons
    const draft={level:'info',icon:'megaphone'}
    function choices(caption,style,values,key){
        const group=node('fieldset',body)
        node('legend',group,caption)
        const grid=node('div',group,null,style)
        for(const [value,content] of Object.entries(values)){
            const cell=gridButton(grid,key==='icon'?value:content,draft[key]===value,()=>{
                draft[key]=value
                grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
                cell.setAttribute('aria-pressed','true')
                preview()
            })
            if(key==='icon')node('i',cell,String.fromCodePoint(content))
            else cell.textContent=content
        }
    }
    const levels=['info','success','warning','error']
    choices(text.ANNOUNCEMENT_TYPE,'levels',Object.fromEntries(levels.map(level=>[level,text['LEVEL_'+level]])),'level')
    choices(text.ANNOUNCEMENT_ICON,'grid symbols',icons,'icon')
    const card=banner(body,{title:text.ANNOUNCEMENTS,level:draft.level,icon:icons[draft.icon]})
    const footer=node('footer',modal)
    node('button',footer,text.CANCEL).onclick=()=>modal.close()
    const submit=node('button',footer,null,'broadcastButton')
    node('i',submit,String.fromCodePoint(icons.megaphone))
    node('span',submit,text.BROADCAST)
    const encoder=new TextEncoder()
    function preview(){
        draft.title=title.value.trim()||text.ANNOUNCEMENTS
        Object.assign(draft,readMessage(message))
        const remaining=255-encoder.encode(draft.message).length
        count.textContent=remaining+' '+text.BYTES_LEFT
        count.classList.toggle('disabled',remaining<0)
        submit.disabled=!draft.message || remaining<0 || !timer.validity.valid
        card.className='broadcast '+draft.level
        card.querySelector('i').textContent=String.fromCodePoint(icons[draft.icon])
        card.querySelector('.broadcastTitle strong').textContent=draft.title
        renderMessage(card.querySelector('p'),draft)
    }
    timer.oninput=preview
    title.oninput=preview
    message.oninput=preview
    submit.onclick=()=>{
        submit.disabled=true
        draft.duration=Math.round(timer.valueAsNumber*1000)
        result=draft
        modal.close()
    }
    modal.onclose=()=>{
        document.removeEventListener('selectionchange',syncToolbar)
        modal.remove()
        complete(result)
    }
    preview()
    modal.showModal()
}

function overlay(kind,data){
    if (kind==='position') {
        const panel=document.getElementById('positionPanel')
        panel.hidden=!data
        if (!data) return
        const {heading,colour,value}=data
        panel.style.setProperty('--accent',colour)
        const values=value.split(', ')
        document.getElementById('headingLabel').textContent=heading
        document.getElementById('direction').style.transform='rotate('+(-45-Number(values[3]))+'deg)'
        panel.querySelectorAll('output').forEach((out,i)=>out.textContent=values[i]+(i===3?'\u00b0':''))
    } else if (kind==='announcement') {
        const stack=document.getElementById('announcements')
        if (stack.childElementCount>=3) stack.firstElementChild.remove()
        const card=banner(stack,data)
        card.style.setProperty('--duration',data.duration+'ms')
        card.onanimationend=event=>{
            if(event.animationName==='announcementOut')card.remove()
        }
    }
}
