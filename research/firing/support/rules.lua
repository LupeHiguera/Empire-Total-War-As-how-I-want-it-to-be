-- A half-second order clock for exactly two line units and one mounted group.
-- Return decisions, never invoke a controller or assume a musket has fired.
local function centre(p)
    local function number(x)
        assert(type(x)=="number" and math.abs(x)<=100000, "position")
        return x
    end
    return {x=number(p.x),z=number(p.z)}
end

local function blocked(u, other, dx, dz, radius)
    local x,z=other.x-u.x,other.z-u.z
    local k=math.max(0,math.min(1,(dx*x+dz*z)/(dx*dx+dz*dz)))
    return (x-k*dx)^2+(z-k*dz)^2<=radius^2
end

local function createPlan(code, axis, cfg)
    local flexible=({["1"]="U",["2"]="S",["3"]="R"})[code]
    local mode=flexible or ({u="U",s="S",r="R"})[code] or code
    local started,gate=nil,mode==code and "free" or nil
    assert(mode=="U" or mode=="S" or mode=="R", "policy")
    local f=centre(axis)
    local n=math.sqrt(f.x*f.x+f.z*f.z)
    assert(n>=0.001, "axis")
    f.x,f.z=f.x/n,f.z/n
    local tick,lead=0,nil
    local past,entered,opened={},{},{}
    local function measure(t, i, q)
        local u,r=q.lines[i],q.rider
        local x,z=r.x-u.x,r.z-u.z
        local depth,side=x*f.x+z*f.z,x*f.z-z*f.x
        local gap=math.sqrt(x*x+z*z)
        local settled=#past==cfg.history
        for k=1,#past do
            local h=past[k].lines[i]
            if (h.x-u.x)^2+(h.z-u.z)^2>cfg.drift^2 then settled=false end
        end
        local state="ready"
        if not u.inside then
            entered[i]=nil
            state="outside"
        else
            entered[i]=entered[i] or t
            if depth<=cfg.standOff+cfg.margin then state="behind"
            elseif depth*cfg.tangent-math.abs(side)<=cfg.margin then state="angle"
            elseif not settled then state="moving"
            elseif blocked(u,q.lines[3-i],x,z,cfg.screen) then state="screen" end
        end
        local risk
        if state=="ready" then
            -- In a fixed frame, extrapolate the last 0.5 and 2 seconds of
            -- rider movement. Never count our own advance as a cavalry charge.
            for _,span in ipairs({1,cfg.history}) do
                local h=past[#past+1-span].rider
                local k=(1+cfg.prepare+cfg.cushion)/span
                local a,b=x+k*(r.x-h.x),z+k*(r.z-h.z)
                local d,s=a*f.x+b*f.z,a*f.z-b*f.x
                if d<=cfg.standOff+cfg.margin then risk="depth"
                elseif not risk and d*cfg.tangent-math.abs(s)<=cfg.margin then risk="arc" end
            end
        end
        return {state=state,settled=settled,gap=gap,depth=depth,risk=risk,open=opened[i]}
    end
    return function(frame)
        assert(frame.tick==tick+1 and frame.tick<=480, "sample")
        assert(#frame.lines==2, "line count")
        local q={rider=centre(frame.rider),lines={}}
        for i=1,2 do
            local p=frame.lines[i]
            assert(type(p.inside)=="boolean", "range flag")
            q.lines[i]=centre(p)
            q.lines[i].inside=p.inside
        end
        tick=tick+1
        local rows={measure(tick,1,q),measure(tick,2,q)}
        if not gate then
            if q.lines[1].inside or q.lines[2].inside then
                started=started or tick
                if rows[1].depth<=cfg.holdDepth+cfg.holdSlack then gate="depth"
                elseif (q.lines[1].inside and rows[1].gap<=cfg.close) or
                    (q.lines[2].inside and rows[2].gap<=cfg.close) then gate="near"
                elseif tick-started>=cfg.holdLimit then gate="deadline"
                elseif flexible and (rows[1].risk or rows[2].risk) then gate="risk" end
            else started=nil end
        end
        for i=1,2 do
            local row=rows[i]
            row.gate=gate
            if not gate and row.state=="ready" then row.state="withheld" end
            if not opened[i] and row.state~="withheld" then
                if row.state=="ready" then
                    if not lead then
                        lead=tick
                        row.signal="first"
                    elseif mode=="U" then row.signal="free"
                    elseif tick-lead>=cfg.interval then row.signal="interval"
                    elseif mode=="R" then row.signal=row.risk end
                elseif entered[i] and (row.gap<=cfg.close or tick-entered[i]>=cfg.timeout) then
                    row.signal="fallback"
                end
                if row.signal then
                    opened[i]=tick
                    row.open=tick
                end
            end
        end
        past[#past+1]=q
        if #past>cfg.history then table.remove(past,1) end
        return rows
    end
end
return createPlan
