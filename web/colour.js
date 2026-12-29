function colourPicker(form,field,title){
    const picker=el('div','',form,'picker')
    if(field.label && field.label!==title)el('div',field.label,picker,'colourLabel')
    const plane=el('div','',picker,'plane')
    const marker=el('span','',plane)
    const hue=el('input','',picker,'hue')
    hue.type='range'
    hue.max=360
    hue.step='any'
    hue.setAttribute('aria-label','Hue')
    const line=el('label','',picker,'hexLine')
    const sample=el('span','',line,'sample')
    el('span','HEX',line)
    const hex=el('input','',line)
    hex.autocomplete='off'
    hex.required=true
    hex.pattern='#?[0-9a-fA-F]{6}'
    hex.maxLength=7
    hex.placeholder='#RRGGBB'
    hex.setAttribute('aria-label',field.label || title)
    let saturation,brightness
    hue.value=254

    function draw(){
        plane.style.backgroundColor='hsl('+hue.value+' 100% 50%)'
        marker.style.left=saturation*100+'%'
        marker.style.top=(1-brightness)*100+'%'
        sample.style.backgroundColor='#'+hex.value.replace('#','')
    }

    function readHex(){
        if(!hex.validity.valid)return
        const [r,g,b]=hex.value.replace('#','').match(/../g).map(x=>parseInt(x,16)/255)
        brightness=Math.max(r,g,b)
        const delta=brightness-Math.min(r,g,b)
        saturation=brightness ? delta/brightness : 0
        if(delta){
            const sector=brightness===r ? (g-b)/delta : brightness===g ? 2+(b-r)/delta : 4+(r-g)/delta
            hue.value=(sector*60+360)%360
        }
        draw()
    }

    function update(){
        const channel=offset=>{
            const k=(Number(hue.value)/60+offset)%6
            const v=brightness*(1-saturation*Math.max(0,Math.min(k,4-k,1)))
            return Math.round(v*255).toString(16).padStart(2,'0')
        }
        hex.value='#'+channel(5)+channel(3)+channel(1)
        draw()
    }

    const clamp=n=>Math.max(0,Math.min(1,n))
    function pick(e){
        const box=plane.getBoundingClientRect()
        saturation=clamp((e.clientX-box.left)/box.width)
        brightness=1-clamp((e.clientY-box.top)/box.height)
        update()
    }
    plane.onpointerdown=e=>{
        if(e.button!==0)return
        plane.setPointerCapture(e.pointerId)
        pick(e)
    }
    plane.onpointermove=e=>{if(plane.hasPointerCapture(e.pointerId))pick(e)}
    hue.oninput=update
    hex.oninput=readHex
    hex.value=field.value || '#000000'
    if(!hex.validity.valid)hex.value='#000000'
    readHex()
    return {
        focus:()=>hex.select(),
        get value(){return '#'+hex.value.replace('#','').toLowerCase()}
    }
}
