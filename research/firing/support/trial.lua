-- Svea supporting fire. Single-player historical diagnostic only.
-- One script, stock scenario XML, two distinct lines and one mounted unit.
-- Nothing on the disk or HUD is edited by this script.
local mode="__MODE__"
local cfg=__SETTINGS__
local march=__MARCH__
local roster=__ROSTER__
local createPlan=(function()
__RULES__
end)()

local function install()
    if not empire_battle or not battle_vector then return end
    if SveaSupportTick or SveaSupportPhase then return end
    local sim=empire_battle:new()
    local order=createPlan(mode,march.axis,cfg)
    local seen,finished,armed,t=false,false,false,0
    local registered,busy=false,false
    local held={}
    local function emit(s)
        pcall(function() sim:out("SveaSupport,"..mode..","..s) end)
    end
    local function accept(ok)
        -- Methods which return nothing on success are used in stock scripts.
        if ok==false then error("declined") end
    end
    local function invoke(fn)
        local ok,value=pcall(fn)
        return ok and value~=false
    end
    local function finish(reason)
        if finished then return end
        finished=true
        local failures=0
        if registered and not invoke(function() return sim:unregister_timer("SveaSupportTick") end) then
            failures=failures+1
        end
        -- The same cleanup runs after an incomplete deployment. Attempt each
        -- controller separately even if an earlier controller rejected a call.
        for i=#held,1,-1 do
            local row=held[i]
            if row.muted and not invoke(function() return row.c:fire_at_will(true) end) then
                failures=failures+1
            end
            if not invoke(function() return row.c:release_control() end) then
                failures=failures+1
            end
        end
        emit("end,"..t..","..reason..","..failures)
    end
    local function available(u)
        local alive=u:number_of_men_alive()
        local routing=u:is_routing()
        assert(type(alive)=="number" and alive>=0 and type(routing)=="boolean","status")
        return alive>0 and not routing,alive
    end
    local function locate(u)
        local p=u:position()
        return {x=p:get_x(),z=p:get_z()}
    end
    local function sample()
        t=t+1
        local target=held[3].u
        local alive={}
        for i=1,3 do
            local ok,n=available(held[i].u)
            if not ok then finish("inactive") return end
            alive[i]=n
        end
        local q={tick=t,lines={},rider=locate(target)}
        for i=1,2 do
            local u=held[i].u
            local p=locate(u)
            p.inside=u:unit_in_range(target)
            q.lines[i]=p
        end
        local results=order(q)
        -- Sample clock and headcounts are observations only. The policy uses
        -- callback order. The engine clock may be absent or use unknown units.
        local ok,clock=pcall(function() return sim:game_time() end)
        if not ok or type(clock)~="number" then clock="-" end
        local report={t,q.rider.x,q.rider.z}
        for i=1,2 do
            local row,r,p=held[i],results[i],q.lines[i]
            if r.signal then
                assert(row.muted,"repeat")
                accept(row.c:fire_at_will(true))
                row.muted=false
            end
            report[#report+1]=p.x
            report[#report+1]=p.z
            report[#report+1]=p.inside and 1 or 0
            report[#report+1]=r.state
            report[#report+1]=r.risk or "-"
            report[#report+1]=r.signal or "-"
        end
        for i=1,3 do report[#report+1]=alive[i] end
        report[#report+1]=clock
        report[#report+1]=results[1].gate or "-"
        emit("sample,"..table.concat(report,","))
        if t>=480 then finish("limit") end
    end
    local function vector(p)
        local v=battle_vector:new()
        accept(v:set(p.x,0,p.z))
        return v
    end
    local function setup()
        local forces=sim:alliances()
        local slots,index={},{}
        -- Resolve the complete pinned roster before taking any control.
        -- Only the unit collection's count method is in a local land example.
        -- The builder checks the number of sides and armies in the pinned map.
        if type(forces.count)=="function" then assert(forces:count()==2,"sides") end
        local armies={}
        for side=1,2 do
            local armySet=forces:item(side):armies()
            if type(armySet.count)=="function" then assert(armySet:count()==1,"armies") end
            local army=armySet:item(1)
            local units=army:units()
            assert(units:count()==(side==1 and 16 or 19),"count")
            armies[side]={army=army,units=units}
        end
        for i,s in ipairs(roster) do
            local army=armies[s[1]]
            local u=army.units:item(s[2])
            assert(u and not index[u],"missing or repeated unit")
            index[u]=true
            slots[i]={u=u,army=army.army}
        end
        local function methods(obj,keys)
            for _,k in ipairs(keys) do assert(type(obj[k])=="function","unavailable") end
        end
        methods(sim,{"register_repeating_timer","unregister_timer","out"})
        for i=1,3 do
            methods(slots[i].u,{"number_of_men_alive","is_routing","position"})
            if i<3 then methods(slots[i].u,{"unit_in_range"}) end
            assert(available(slots[i].u),"inactive deployment")
        end
        local controllers={}
        for i,r in ipairs(slots) do
            local c=r.army:create_unit_controller()
            assert(c and not controllers[c],"missing or repeated controller")
            controllers[c]=true
            methods(c,{"add_units","take_control","release_control"})
            if i~=3 then methods(c,{"fire_at_will"}) end
            if i<3 then methods(c,{"guard_mode","goto_location","goto_location_q"})
            elseif i==3 then methods(c,{"goto_location","attack_unit_q"})
            else methods(c,{"halt"}) end
            r.c=c
        end
        local start={vector(march[1][1]),vector(march[2][1])}
        local final={vector(march[1][2]),vector(march[2][2])}
        local approach=vector(march.approach)
        for i,r in ipairs(slots) do
            accept(r.c:add_units(r.u))
            held[i]=r
            accept(r.c:take_control())
            if i>3 then accept(r.c:halt()) end
            if i~=3 then
                r.muted=true
                accept(r.c:fire_at_will(false))
            end
        end
        for i=1,2 do accept(held[i].c:guard_mode(true)) end
        registered=true
        accept(sim:register_repeating_timer("SveaSupportTick",500))
        for i=1,2 do
            accept(held[i].c:goto_location(start[i],true))
            accept(held[i].c:goto_location_q(final[i],true))
        end
        accept(held[3].c:goto_location(approach,true))
        accept(held[3].c:attack_unit_q(held[1].u,true,true))
        emit("deployed")
        armed=true
    end
    function SveaSupportTick()
        if finished or not armed or busy then return end
        busy=true
        if not pcall(sample) then finish("sample_error") end
        busy=false
    end
    function SveaSupportPhase(event)
        if seen or finished then return end
        local ok,phase=pcall(function() return event:get_name() end)
        if not ok or phase~="Deployed" then return end
        seen=true
        if not pcall(setup) then finish("setup_error") end
    end
    accept(sim:register_battle_phase_handler("SveaSupportPhase"))
    emit("loaded,__SERIES__")
end
if pcall then pcall(install) end
