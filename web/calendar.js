// Keep the editable date segments and ISO form value, with an inline EWE calendar.
function datePicker(label,input,index){
    const wrap=document.createElement('div')
    wrap.className='datePicker'
    label.replaceWith(wrap)
    wrap.append(label)
    const toggle=el('button','',wrap,'calendarToggle')
    toggle.type='button'
    toggle.setAttribute('aria-label','Choose date')
    toggle.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/></svg>'
    const calendar=el('div','',wrap,'calendar')
    calendar.id='calendar-'+index
    toggle.setAttribute('aria-controls',calendar.id)
    const min=input.min||'0001-01-01',max=input.max||'9999-12-31'
    const first=Number(min.slice(0,4)),last=Number(max.slice(0,4))
    const pad=n=>String(n).padStart(2,'0')
    const ym=(y,m)=>String(y).padStart(4,'0')+'-'+pad(m)
    const months=style=>Array.from({length:12},(_,i)=>new Date(2000,i,1).toLocaleDateString('en-NZ',{month:style}))
    const full=months('long'),short=months('short')
    let year,month,mode,page

    function close(){
        calendar.hidden=true
        toggle.setAttribute('aria-expanded','false')
    }
    function button(parent,text,run,disabled=false){
        const btn=el('button',text,parent)
        btn.type='button'
        btn.disabled=disabled
        btn.onclick=run
        return btn
    }
    function draw(focus){
        calendar.replaceChildren()
        const days=mode==='days',years=mode==='years'
        const nav=el('div','',calendar,'calendarNav')
        const heading=el('div','',nav)
        heading.setAttribute('aria-live','polite')
        if(years)el('strong',page+' \u2013 '+Math.min(page+11,last),heading)
        else{
            if(days)button(heading,full[month-1],()=>{mode='months';draw()})
            button(heading,year,()=>{mode='years';page=first+12*Math.floor((year-first)/12);draw()})
        }
        for(const dir of [-1,1]){
            const bound=dir<0?min:max
            const disabled=years?(dir<0?page<=first:page+11>=last):
                days?ym(year,month)===bound.slice(0,7):year===(dir<0?first:last)
            const arrow=button(nav,dir<0?'\u2039':'\u203a',()=>{
                if(years)page+=dir*12
                else if(!days)year+=dir
                else{
                    const n=month-1+dir
                    year+=Math.floor(n/12)
                    month=(n+12)%12+1
                }
                draw(dir)
            },disabled)
            arrow.dataset.dir=dir
            arrow.setAttribute('aria-label',(dir<0?'Previous ':'Next ')+(years?'years':days?'month':'year'))
            if(dir<0)nav.prepend(arrow)
        }
        const grid=el('div','',calendar,'calendarGrid '+mode)
        function option(text,selected,disabled,run){
            button(grid,text,run,disabled).setAttribute('aria-pressed',String(selected))
        }
        if(days){
            for(const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])el('span',day,grid)
            const prefix=ym(year,month)
            const date=new Date(prefix+'-01T00:00:00Z')
            const offset=(date.getUTCDay()+6)%7
            date.setUTCMonth(month,0)
            for(let i=0;i<offset;i++)el('span','',grid)
            for(let day=1;day<=date.getUTCDate();day++){
                const value=prefix+'-'+pad(day)
                option(day,value===input.value,value<min||value>max,()=>{
                    input.value=value
                    input.dispatchEvent(new Event('change',{bubbles:true}))
                    close()
                    input.focus()
                })
            }
        }else{
            for(let i=0;i<12;i++){
                const value=years?page+i:i+1
                const prefix=ym(year,value)
                const disabled=years?value>last:prefix<min.slice(0,7)||prefix>max.slice(0,7)
                option(years?value:short[i],value===(years?year:month),disabled,()=>{
                    if(years){year=value;mode='months'}
                    else{month=value;mode='days'}
                    draw()
                })
            }
        }
        const arrow=calendar.querySelector('[data-dir="'+focus+'"]:enabled')
        const target=arrow||grid.querySelector('[aria-pressed=true]:enabled')||grid.querySelector('button:enabled')
        target?.focus({preventScroll:true})
    }
    toggle.onclick=()=>{
        if(!calendar.hidden)return close()
        const today=new Date().toISOString().slice(0,10)
        const value=input.value||today
        const initial=value<min?min:value>max?max:value
        ;[year,month]=initial.split('-').map(Number)
        mode='days'
        calendar.hidden=false
        toggle.setAttribute('aria-expanded','true')
        draw()
    }
    wrap.onkeydown=e=>{
        if(e.key==='Escape'&&!calendar.hidden){
            e.preventDefault()
            e.stopPropagation()
            close()
            toggle.focus()
        }else if(e.key==='F4'||(e.key==='ArrowDown'&&e.altKey)){
            e.preventDefault()
            toggle.click()
        }
    }
    input.oninput=close
    wrap.onfocusout=()=>setTimeout(()=>{if(!wrap.contains(document.activeElement))close()},0)
    close()
}
