-- Test doubles for one trusted script in a fresh Lua 5.1 VM. No file access.
-- Every controller and every release is identified separately.
return function(roster, samples, opts)
    local result={actors={},log={},faults=0,phase=0,registered=0,removed=0,read=0,tick=0}
    local units,controllers={},{}
    local function check(v,label)
        if not v then
            result.bad=label
            error(label)
        end
    end
    local function denied(key,i)
        if opts.fault==key and (not opts.actor or i==opts.actor)
            and (not opts.at or result.tick==opts.at) then
            result.faults=result.faults+1
            if opts.throw then error("test failure") end
            return true
        end
        return false
    end
    local function remove(object,key,i)
        if opts.missing==key and (not opts.actor or opts.actor==i) then object[key]=nil end
    end
    local function snapshot(i)
        check(i<=3,"reserve query")
        local s=samples[math.min(#samples,math.max(1,result.tick))]
        if i==3 then return s.rider end
        return s.lines[i]
    end
    for i=1,35 do
        local unit={}
        function unit:number_of_men_alive()
            if denied("dead",i) then return 0 end
            if i==3 then return 16 end
            return 80
        end
        function unit:is_routing()
            return denied("routing",i)
        end
        function unit:position()
            if denied("position",i) then return nil end
            local p=snapshot(i)
            return {get_x=function() return p.x end,get_z=function() return p.z end}
        end
        function unit:unit_in_range(target)
            check(i<3 and target==units[3],"wrong range check")
            result.read=result.read+1
            if denied("range",i) then return 1 end
            return snapshot(i).inside
        end
        for _,key in ipairs({"is_routing","number_of_men_alive","unit_in_range","position"}) do remove(unit,key,i) end
        units[i]=unit
    end
    local function make(i)
        local a={added=0,taken=0,off=0,on=0,guard=0,halt=0,moved=0,queued=0,attacked=0,
            released=0,held=false,enabled=true}
        result.actors[i]=a
        local c={}
        function c:add_units(u)
            check(units[i]==u,"wrong unit")
            a.added=a.added+1
            if denied("add",i) then return false end
        end
        function c:take_control()
            check(a.added==1,"unassigned")
            a.taken=a.taken+1
            if denied("take",i) then return false end
            a.held=true
        end
        function c:release_control()
            a.released=a.released+1
            if denied("release",i) then return false end
            a.held=false
        end
        function c:fire_at_will(v)
            check(i~=3 and a.held and type(v)=="boolean","fire permission")
            if v then
                a.on=a.on+1
                a.time=result.tick
                if denied("on",i) then return false end
                if opts.reenter then SveaSupportTick() end
            else
                a.off=a.off+1
                if denied("off",i) then return false end
            end
            a.enabled=v
        end
        function c:guard_mode(v)
            check(i<3 and v==true and a.held,"guard")
            a.guard=a.guard+1
            if denied("guard",i) then return false end
        end
        function c:halt()
            check(i>3 and a.held,"hold other units")
            a.halt=a.halt+1
            if denied("halt",i) then return false end
        end
        function c:goto_location(p,run)
            check(i<=3 and a.held and run and p.y==0,"move")
            a.moved=a.moved+1
            a.start=p
            if denied("move",i) then return false end
        end
        function c:goto_location_q(p,run)
            check(i<3 and a.held and run and a.moved==1 and p.y==0,"queue")
            a.queued=a.queued+1
            a.final=p
            if denied("queue",i) then return false end
        end
        function c:attack_unit_q(target,run,melee)
            check(i==3 and target==units[1] and run and melee and a.held and a.moved==1,"mounted order")
            a.attacked=a.attacked+1
            if denied("attack",i) then return false end
        end
        for k in pairs(c) do remove(c,k,i) end
        return c
    end
    local function collection(side)
        local list={}
        function list:count()
            if opts.count and side==1 then return 15 end
            return side==1 and 16 or 19
        end
        function list:item(name)
            for i,s in ipairs(roster) do
                if s[1]==side and s[2]==name then
                    if opts.no_unit==i then return nil end
                    if opts.repeat_unit==i then return units[1] end
                    return units[i]
                end
            end
        end
        remove(list,"count")
        local army={}
        function army:units() return list end
        function army:create_unit_controller()
            local i=#controllers+1
            check(roster[i][1]==side,"wrong alliance")
            if opts.repeat_controller==i then return controllers[1] end
            if denied("controller",i) then return nil end
            controllers[i]=make(i)
            return controllers[i]
        end
        local armies={item=function(_,k) check(k==1,"wrong army") return army end}
        if opts.outer then armies.count=function() return opts.outer==1 and 2 or 1 end end
        return {armies=function() return armies end}
    end
    local sides={item=function(_,i) check(i==1 or i==2,"wrong side") return collection(i) end}
    if opts.outer then sides.count=function() return opts.outer==2 and 3 or 2 end end
    local sim={}
    function sim:alliances() return sides end
    function sim:out(s)
        if denied("out") then return false end
        result.log[#result.log+1]=s
    end
    function sim:game_time() return result.tick*500 end
    function sim:register_battle_phase_handler(name)
        check(name=="SveaSupportPhase","phase name")
        if denied("phase") then return false end
        result.phase=result.phase+1
    end
    function sim:register_repeating_timer(name,ms)
        check(name=="SveaSupportTick" and ms==500,"clock")
        result.registered=result.registered+1
        if opts.reenter then SveaSupportTick() end
        if denied("timer") then return false end
    end
    function sim:unregister_timer(name)
        check(name=="SveaSupportTick","clock cleanup")
        result.removed=result.removed+1
        if denied("unregister") then return false end
    end
    for k in pairs(sim) do remove(sim,k) end
    empire_battle={new=function() return sim end}
    battle_vector={new=function()
        return {set=function(self,x,y,z) self.x=x self.y=y self.z=z end}
    end}
    if opts.no_engine then empire_battle=nil end
    if opts.no_vector then battle_vector=nil end
    if opts.conflict then SveaSupportTick="busy" end
    function result.deploy()
        if result.phase==0 then return end
        SveaSupportTick()
        SveaSupportPhase({})
        SveaSupportPhase({get_name=function() return "Deployment" end})
        check(result.registered==0 and #controllers==0,"too soon")
        local e={get_name=function() return "Deployed" end}
        SveaSupportPhase(e)
        SveaSupportPhase(e)
    end
    function result.drive(n)
        for i=1,n do
            result.tick=i
            SveaSupportTick()
        end
    end
    return result
end
