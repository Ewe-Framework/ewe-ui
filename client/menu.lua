-- Keep callbacks in Lua. Only display data and a per-menu row key cross into NUI.
local function validNumber(row, value)
    if type(value)~='number' or value<row.min or value>row.max then return false end
    local steps=(value-row.min)/row.step
    return math.abs(steps-math.floor(steps+0.5))<=0.000001
end

function EweContext.prepare(menu, actions)
    local function build(item, disabled)
        local row = {
            title=item.title, subtitle=item.subtitle, label=item.label, description=item.description,
            icon=EweContext.icons[item.icon] or item.icon, value=item.value, colour=item.colour,
            arrow=item.arrow, disabled=disabled or item.disabled,
            keepInvalid=item.keepInvalid, requiresValid=item.requiresValid
        }
        if item.type=='text' then
            row.mode='text'
            row.centerVertically=item.centerVertically
            return row
        end
        if item.items and item.type~='grid' and item.type~='palette' then
            row.items = {}
            for i,child in ipairs(item.items) do
                row.items[i] = build(child, row.disabled)
            end
            return row
        end

        local mode = 'select'
        if item.type=='palette' or item.type=='grid' then
            mode=item.type
            row.caption,row.display=item.caption,item.display
            row.columns=item.columns or (mode=='palette' and 10 or 2)
            assert(math.type(row.columns)=='integer' and row.columns>=1 and row.columns<=16,'Invalid grid columns')
            row.options={}
            local seen={}
            for i,option in ipairs(item.options) do
                local value=option.value
                assert((type(value)=='string' or type(value)=='number') and not seen[value],'Expected unique grid values')
                seen[value]=true
                if mode=='palette' or option.colour then
                    assert(type(option.colour)=='string' and option.colour:match('^#%x%x%x%x%x%x$'),'Invalid grid colour')
                end
                row.options[i]={value=value,label=option.label,colour=option.colour,
                    icon=EweContext.icons[option.icon] or option.icon,disabled=option.disabled}
            end
            assert(#row.options>0,'Grid requires options')
        elseif type(item.toggle)=='boolean' then
            mode = 'toggle'
            if type(row.value)~='boolean' then row.value=item.toggle end
        elseif item.min~=nil or item.max~=nil then
            mode = 'number'
            row.min, row.max, row.step = item.min, item.max, item.step or 1
            assert(type(row.min)=='number' and type(row.max)=='number' and row.min<=row.max
                and type(row.step)=='number' and row.step>0, 'Invalid context menu range')
            row.value = row.value or row.min
            assert(validNumber(row,row.value), 'Invalid context menu starting value')
        end
        row.mode = mode
        row.key = #actions+1
        row.closeOnSelect = item.closeOnSelect
        if row.closeOnSelect==nil then row.closeOnSelect=mode=='select' end
        actions[row.key] = {item=item, row=row}
        return row
    end
    local page = build(menu)
    page.anchor = menu.anchor
    page.depth,page.hasBack,page.accent=menu.depth,menu.onBack~=nil,menu.accent
    page.labels = menu.labels
    return page
end

function EweContext.activate(action, value, finish)
    if not action or action.row.disabled then return end
    local item, row = action.item, action.row
    if row.mode=='grid' or row.mode=='palette' then
        local allowed=false
        for _,option in ipairs(row.options) do
            if option.value==value and not option.disabled then allowed=true break end
        end
        if not allowed then return end
    elseif row.mode=='number' then
        if not validNumber(row,value) then return end
    elseif row.mode=='toggle' then
        if type(value)~='boolean' then return end
    end
    if row.mode~='select' then
        if row.value==value then return end
        row.value=value
    end

    -- A closing action can immediately open another UI from its callback.
    if row.closeOnSelect then finish(item.id or true) end
    if row.mode=='select' then
        if item.onSelect then item.onSelect(item.id, row.value) end
    elseif item.onChange then
        item.onChange(value, item.id)
    end
end
