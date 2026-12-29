EweContext = {}

-- CEF owns both ends of the drag. GTA aim controls can be inactive in vehicles.
local dragPitch
function EweContext.look(dx,dy,start,rotate)
    if type(dx)~='number' or type(dy)~='number' then return end
    local yaw,pitch=dx*0.18,dy*0.12
    if rotate then return rotate(yaw,pitch) end
    -- Vehicle follow cameras can return a different relative pitch after a write.
    -- Seed once from the rendered angle so a horizontal drag never adds pitch.
    if start or not dragPitch then dragPitch=GetGameplayCamRot(2).x end
    if dx~=0 then SetGameplayCamRelativeHeading(GetGameplayCamRelativeHeading()-yaw) end
    if dy~=0 then
        dragPitch=math.max(-45.0,math.min(30.0,dragPitch-pitch))
        SetGameplayCamRelativePitch(dragPitch,1.0)
    end
end

local function blockPause()
    DisableControlAction(0,199,true)
    DisableControlAction(0,200,true)
    DisableControlAction(0,322,true)
    DisableControlAction(0,202,true)
    DisableControlAction(0,177,true)
end

-- Pause is triggered on key release, after NUI can already have closed.
function EweContext.consumeEscape(state)
    state.closing=true
    CreateThread(function()
        local untilTime=GetGameTimer()+200
        repeat
            blockPause()
            if IsPauseMenuActive() then SetPauseMenuActive(false) end
            if IsDisabledControlPressed(0,322) or IsDisabledControlPressed(0,200) then
                untilTime=GetGameTimer()+100
            end
            Wait(0)
        until GetGameTimer()>=untilTime
        state.closing=false
    end)
end

-- Keep wheel input in NUI, including while a shared dialog owns focus.
local scrollControls={
    81,82,83,84,85,                   -- Vehicle radio stations, tracks and wheel
    14,15,16,17,50,99,100,115,116,261,262, -- Weapon selection and aiming
    96,97,334,335,336,                -- Vehicle camera and slow motion
    180,181,198,241,242               -- Phone, frontend and cursor scrolling
}
local menuControls={1,2,24,25,37,68,69,70,91,92,114,140,141,142,257,263,264,331,348}
function EweContext.controls(browsing,editing)
    blockPause()
    for _,control in ipairs(scrollControls) do DisableControlAction(0,control,true) end
    if browsing then
        DisablePlayerFiring(PlayerId(),true)
        for _,control in ipairs(menuControls) do DisableControlAction(0,control,true) end
        if editing then
            for control=157,165 do DisableControlAction(0,control,true) end
        end
    end
end
