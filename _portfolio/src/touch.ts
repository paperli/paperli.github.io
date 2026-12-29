function pressure(button?:GamepadButton) {
  if (!button) return 0
  // Some controllers only expose a digital press. Keep partial analog pulls.
  return button.value > 0 ? Math.min(1,button.value) : button.pressed ? 1 : 0
}

function axis(value = 0) {
  return Number.isFinite(value) ? Math.max(-1,Math.min(1,value)) : 0
}

function touchProfile(id:string) {
  return id.startsWith('oculus-touch') || id.startsWith('meta-quest-touch')
}

// One per controller. Read the runtime's current buttons without consuming
// select/squeeze events, so posing is independent of travel and picking.
export class TouchPose {
  trigger = 0
  triggerTouch = 0
  grip = 0
  primary = 0
  secondary = 0
  stick = 0
  rest = 0
  press = 0
  stickX = 0
  stickY = 0
  private source?:XRInputSource
  private touch = false

  update(source:XRInputSource|undefined, dt:number) {
    const changed = this.source !== source
    if (changed) {
      this.source = source
      this.touch = source?.profiles?.some(touchProfile) ?? false
    }
    // The input-source lifecycle is authoritative. Some tracked gamepads
    // report connected=false until the first reconnect.
    const pad = source?.gamepad
    const ready = pad && (pad.mapping==='xr-standard' || this.touch)
    const buttons = ready ? pad.buttons : undefined
    const axes = ready ? pad.axes : undefined
    // WebXR reserves 0/1 for trigger/squeeze, 2 for touchpad and 3 for stick.
    // Touch Plus, Touch Pro and Oculus Touch add A/X, B/Y and thumbrest at 4–6.
    const trigger = pressure(buttons?.[0])
    const squeeze = pressure(buttons?.[1])
    const stick = buttons?.[3]
    const first = this.touch ? buttons?.[4] : undefined
    const second = this.touch ? buttons?.[5] : undefined
    const rest = this.touch ? buttons?.[6] : undefined
    const x = axis(axes?.[2]), y = axis(axes?.[3])
    const a = pressure(first), b = pressure(second), click = pressure(stick)
    // A press wins over incidental contact on an adjacent capacitive surface.
    // A moving stick also works on controllers without a touch sensor.
    let target = 0
    if (a) target = 4
    else if (b) target = 5
    else if (click || x*x+y*y > .12*.12) target = 3
    else if (first?.touched) target = 4
    else if (second?.touched) target = 5
    else if (stick?.touched) target = 3
    else if (rest?.touched || pressure(rest)) target = 6

    // One common blend keeps the four thumb weights summing to at most one.
    // Snap to the first sample after a hand swap and clear on disconnect.
    const t = changed || !ready ? 1 : 1-Math.exp(-32*Math.max(0,dt))
    this.trigger += (trigger-this.trigger)*t
    this.triggerTouch += (Number(!!(trigger || buttons?.[0]?.touched))-this.triggerTouch)*t
    this.grip += (squeeze-this.grip)*t
    this.primary += (Number(target===4)-this.primary)*t
    this.secondary += (Number(target===5)-this.secondary)*t
    this.stick += (Number(target===3)-this.stick)*t
    this.rest += (Number(target===6)-this.rest)*t
    this.press += ((a || b || click)-this.press)*t
    this.stickX += ((target===3 ? x : 0)-this.stickX)*t
    this.stickY += ((target===3 ? y : 0)-this.stickY)*t
  }
}
