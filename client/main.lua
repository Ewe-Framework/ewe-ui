local positionOwner
exports('GetPrimaryColour',function() return Config.PrimaryColour end)
local current, prompt, counter, radial = nil,nil,0,{}
local function nextId()
    counter=counter+1
    return counter
end
local function send(kind,data,id)
    SendNUIMessage({
        kind = kind,
        data = data,
        id = id,
        theme = {
            Accent = Config.PrimaryColour,
            Duration = Config.NotifyDuration,
            Position = Config.NotifyPosition,
            Colours = Config.NotifyColours,
        },
    })
end
local function finish(value,escape)
    local task=current
    if not task then return end
    current=nil
    if task.kind=='context' then
        task.actions=nil
        SetNuiFocusKeepInput(false)
    end
    if escape and task.focus then EweContext.consumeEscape(task) end
    if task.focus then SetNuiFocus(false,false) end
    send('close',{},task.id)
    if task.promise then task.promise:resolve({value=value}) end
end
-- A resource can replace its live page as game state changes, keeping focus and scroll.
local function showPage(task,data)
    local actions={}
    local page=EweContext.prepare(data,actions)
    task.id,task.actions,task.editing=nextId(),actions,false
    task.onBack,task.onClose,task.rotate=data.onBack,data.onClose,data.rotate
    send('contextPage',page,task.id)
end

local function open(kind,data,owner,live)
    if live and current and current.live and current.owner==owner then
        showPage(current,data)
        return true
    end
    if current or IsNuiFocused() then return false end
    local focus=kind~='bar' and kind~='circle'
    local task={owner=owner,focus=focus,id=nextId(),live=live,kind=kind}
    if live then
        showPage(task,data)
    else
        task.promise=promise.new()
    end
    if kind=='context' and not live then
        task.actions={}
        data=EweContext.prepare(data,task.actions)
    end
    current=task
    if focus then SetNuiFocus(true,true) end
    if kind=='context' then SetNuiFocusKeepInput(not data.anchor) end
    if kind=='context' or kind=='input' or kind=='alert' or kind=='composer' then
        CreateThread(function()
            while current==task do
                EweContext.controls(kind=='context',task.editing)
                Wait(0)
            end
        end)
    end
    if live then return true end
    send(kind,data,task.id)
    local timeout = focus and 120000 or (data.duration or Config.NotifyDuration)+2000
    SetTimeout(timeout,function() if task==current then finish(false) end end)
    return Citizen.Await(task.promise).value
end
RegisterNUICallback('contextAction',function(d,cb)
    local task=current
    if not task or task.kind~='context' or task.id~=d.id then return cb(false) end
    cb(true)
    if d.back then
        if task.onBack then task.onBack() end
    elseif d.editing~=nil then
        task.editing=d.editing==true
    else
        EweContext.activate(task.actions[d.key], d.value, finish)
    end
end)
RegisterNUICallback('contextLook',function(d,cb)
    if current and current.kind=='context' and current.id==d.id then
        EweContext.look(d.dx,d.dy,d.start,current.rotate)
    end
    cb(true)
end)
RegisterNUICallback('result',function(d,cb)
    if current and current.id==d.id and (current.kind~='context' or d.value==false) then
        local onClose=current.onClose
        finish(d.value,d.escape)
        cb(true)
        if onClose then onClose(d.escape) end
        return
    end
    cb(true)
end)
exports('ShowContextPage',function(page)
    return open('context',page,GetInvokingResource(),true)
end)
exports('Announcement',function(data) send('announcement',data) end)
exports('PositionPanel',function(data)
    local owner=GetInvokingResource()
    if not data and positionOwner~=owner then return end
    positionOwner=data and owner or nil
    send('position',data)
end)
exports('CopyText',function(value,label)
    send('copy',{value=value,label=label})
end)
exports('Notify',function(d)
    local id=nextId()
    send('notify',d,id)
    return id
end)
exports('DismissNotify',function(id) send('dismiss',{},id) end)
exports('ShowTextUI',function(d)
    prompt=GetInvokingResource()
    send('prompt',d)
end)
exports('HideTextUI',function()
    if prompt==GetInvokingResource() then prompt=nil send('hide',{}) end
end)
for name,kind in pairs({ProgressBar='bar',ProgressCircle='circle',SkillCheck='skill',AlertDialog='alert',
    AnnouncementDialog='composer',InputDialog='input',ContextMenu='context',ListMenu='list',RadialMenu='radial'}) do
    exports(name,function(d) return open(kind,d,GetInvokingResource()) end)
end
exports('IsUIOpen',function() return current~=nil end)
exports('CloseUI',function()
    if current and current.owner==GetInvokingResource() then finish(false) end
end)
exports('CancelProgress',function()
    if current and not current.focus and current.owner==GetInvokingResource() then finish(false) end
end)
exports('RegisterRadial',function(item)
    local id=nextId()
    radial[id]={owner=GetInvokingResource(),item=item}
    return id
end)
exports('RemoveRadial',function(id)
    if radial[id] and radial[id].owner==GetInvokingResource() then radial[id]=nil end
end)
RegisterCommand('eweradial',function()
    local items={}
    for id,r in pairs(radial) do items[#items+1]={id=id,label=r.item.label} end
    if #items==0 then return end
    local id=open('radial',{items=items},GetCurrentResourceName())
    if radial[id] then radial[id].item.onSelect() end
end,false)
RegisterKeyMapping('eweradial','EWE • Radial menu','keyboard','F2')
RegisterCommand('ewecancel',function()
    if current and not current.focus then finish(false) end
end,false)
RegisterKeyMapping('ewecancel','EWE • Cancel progress','keyboard','BACK')
AddEventHandler('onClientResourceStop',function(name)
    if current and (name==current.owner or name==GetCurrentResourceName()) then finish(false) end
    if positionOwner==name then positionOwner=nil send('position',false) end
    if prompt==name then prompt=nil send('hide',{}) end
    for id,r in pairs(radial) do if r.owner==name then radial[id]=nil end end
end)
