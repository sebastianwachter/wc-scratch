import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from 'vitest'
import {
  fixture,
  fixtureCleanup,
  html,
  oneEvent
} from '@open-wc/testing-helpers'

import { Scratch, ScratchEvents } from '../src/scratch/scratch'

const captureWindowErrors = (): { errors: ErrorEvent[], stop: () => void } => {
  const errors: ErrorEvent[] = []
  const onError = (event: ErrorEvent): void => {
    errors.push(event)
    event.preventDefault()
  }
  window.addEventListener('error', onError)
  return { errors, stop: () => window.removeEventListener('error', onError) }
}

describe('wc-scratch', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    fixtureCleanup()
  })

  it('is defined', async () => {
    // Arrange & Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)

    // Assert
    expect(customElements.get('wc-scratch')).toBe(Scratch)
    expect(comp).toBeInstanceOf(Scratch)
  })

  it.each([
    ['bevel', 'bevel'],
    ['miter', 'miter'],
    ['round', 'round'],
    ['any', 'round']
  ])('should set valid CanvasLineJoin: %s -> %s', async (input, expected) => {
    // Arrange & Act
    const comp = await fixture<Scratch>(html`<wc-scratch brush-shape=${input}><p>Scratch!</p></wc-scratch>`)

    // Assert
    expect(comp.brushShape).toEqual(expected)
  })

  it.each([false, true])('prevents default on touchmove only while drawing and forwards the touch to handleMove (drawing: %s)', async (param) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)
    comp.isDrawing = param

    const touch = new Touch({ identifier: 1, target: document.body, clientX: 1, clientY: 1 })
    const touchEvent = new TouchEvent('touchmove', {
      targetTouches: [touch]
    })

    const preventDefaultSpy = vi.spyOn(touchEvent, 'preventDefault')
    const handleMoveSpy = vi.spyOn(comp, 'handleMove')

    // Act
    window.dispatchEvent(touchEvent)

    // Assert
    expect(preventDefaultSpy).toHaveBeenCalledTimes(param ? 1 : 0)
    expect(handleMoveSpy).toHaveBeenCalledTimes(1)
  })

  it('does not throw on touchmove without any target touch', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    comp.isDrawing = true
    const handleMoveSpy = vi.spyOn(comp, 'handleMove')
    const { errors, stop } = captureWindowErrors()

    // Act
    try {
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [] }))
    } finally {
      stop()
    }

    // Assert
    expect(errors).toEqual([])
    expect(handleMoveSpy).not.toHaveBeenCalled()
  })

  it('does not throw when connected without a slotted element', () => {
    // Arrange
    const comp = document.createElement('wc-scratch')
    const { errors, stop } = captureWindowErrors()

    // Act
    try {
      document.body.appendChild(comp)
    } finally {
      stop()
      comp.remove()
    }

    // Assert
    expect(errors).toEqual([])
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)
  })

  it('does not handle window events after it is removed from the DOM', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    comp.isDrawing = true
    const handleMoveSpy = vi.spyOn(comp, 'handleMove')
    const handleEndSpy = vi.spyOn(comp, 'handleEnd')
    const touch = new Touch({ identifier: 1, target: document.body, clientX: 1, clientY: 1 })

    // Act
    comp.remove()
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 1, clientY: 1 }))
    window.dispatchEvent(new MouseEvent('mouseup'))
    window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [touch] }))
    window.dispatchEvent(new TouchEvent('touchend'))
    window.dispatchEvent(new TouchEvent('touchcancel'))

    // Assert
    expect(handleMoveSpy).not.toHaveBeenCalled()
    expect(handleEndSpy).not.toHaveBeenCalled()
    expect(comp.isDrawing).toEqual(false)
  })

  it('handles window events again once it is re-appended to the DOM', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    const parent = comp.parentElement!
    comp.remove()
    const handleMoveSpy = vi.spyOn(comp, 'handleMove')
    const handleEndSpy = vi.spyOn(comp, 'handleEnd')
    const touch = new Touch({ identifier: 1, target: document.body, clientX: 1, clientY: 1 })

    // Act
    parent.appendChild(comp)
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 1, clientY: 1 }))
    window.dispatchEvent(new MouseEvent('mouseup'))
    window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [touch] }))
    window.dispatchEvent(new TouchEvent('touchend'))
    window.dispatchEvent(new TouchEvent('touchcancel'))

    // Assert
    expect(handleMoveSpy).toHaveBeenCalledTimes(2)
    expect(handleEndSpy).toHaveBeenCalledTimes(3)
  })

  it.each(Object.values(ScratchEvents))('can emit event: %s', async (name) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    const eventPromise = oneEvent(comp, name) as Promise<CustomEvent<number>>

    // Act
    comp.emitEvent(name, 10)

    // Assert
    const event = await eventPromise
    expect(event.detail).toEqual(10)
  })

  it('starts drawing on mousedown on the canvas', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    expect(comp.isDrawing).toBe(false)

    // Act
    comp.canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: 5, clientY: 5 }))

    // Assert
    expect(comp.isDrawing).toBe(true)
  })

  it.each([false, true])('handles user event: start with percentage-update: %s', async (param) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch ?percentage-update=${param}><p>Scratch!</p></wc-scratch>`)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)

    const imageDataSpy = vi.spyOn(comp.context!, 'getImageData')
    const imageData = { data: new Uint8ClampedArray(900).fill(255) } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    vi.spyOn(comp, 'scratch')
    const calcSpy = vi.spyOn(comp, 'calcAreaCleared')

    // Act
    comp.handleStart({ x: 5, y: 5 })

    // Assert
    expect(comp.lastPosition).toEqual({ x: 5, y: 5 })
    expect(comp.scratch).toBeCalledTimes(1)
    expect(comp.isDrawing).toEqual(true)
    expect(calcSpy).toBeCalledTimes(param ? 1 : 0)
  })

  it.each([false, true])('handles user event: move with percentage-update: %s', async (param) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch ?percentage-update=${param}><p>Scratch!</p></wc-scratch>`)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)

    const imageDataSpy = vi.spyOn(comp.context!, 'getImageData')
    const imageData = { data: new Uint8ClampedArray(900).fill(255) } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    comp.isDrawing = true
    vi.spyOn(comp, 'scratch')
    const calcSpy = vi.spyOn(comp, 'calcAreaCleared')

    // Act
    comp.handleMove({ x: 5, y: 5 })

    // Assert
    expect(comp.lastPosition).toEqual({ x: 5, y: 5 })
    expect(comp.scratch).toBeCalledTimes(1)
    expect(calcSpy).toBeCalledTimes(param ? 1 : 0)
  })

  it('handles user event: end', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    comp.isDrawing = true

    // Act
    comp.handleEnd()

    // Assert
    expect(comp.isDrawing).toEqual(false)
  })

  it.each(['abc', '', '0', '-3', 'Infinity'])('falls back to brush size 10 for invalid brush-size: "%s"', async (value) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch brush-size=${value}><p>Scratch!</p></wc-scratch>`)

    // Act
    comp.scratch({ x: 1, y: 1 })

    // Assert
    expect(comp.brushSize).toBe(10)
    expect(comp.context!.lineWidth).toBe(10)
  })

  it('falls back to black for an invalid scratch-color', async () => {
    // Arrange & Act
    const comp = await fixture<Scratch>(html`<wc-scratch scratch-color="not-a-color"><p>Scratch!</p></wc-scratch>`)

    // Assert
    expect(comp.scratchColor).toBe('#000000')
  })

  it.each([0, 1, 2, 3])('generates an array with values at nth: %s index of given array', async (nth) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    expect(comp).toBeInstanceOf(Scratch)
    const sourceArray = [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4]
    const quadrupleAmount = sourceArray.length / 4

    // Act
    const resultArray = comp.getArrayWithValueOfQuadrupleAtNthIndex(sourceArray, nth)

    // Assert
    expect(resultArray.length).toEqual(quadrupleAmount)
    expect(resultArray.filter(num => num === nth + 1).length).toEqual(quadrupleAmount)
  })

  it('calculates its cleared area', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`
      <wc-scratch percentage-update>
        <h1>Scratch!</h1>
      </wc-scratch>
    `)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)

    const imageDataSpy = vi.spyOn(comp.context!, 'getImageData')
    // calcAreaCleared samples the alpha channel at indices 0, 146, 292, ... (stride 146). 800 RGBA values
    // = 200 pixels -> exactly 2 samples (pixel 0 and pixel 146), so 50% and 100% are reachable.
    const allFilledWithBlack = new Array(800).fill(0)
    for (let i = 3; i < allFilledWithBlack.length; i += 4) {
      allFilledWithBlack.splice(i, 1, 255)
    }
    let imageData = { data: allFilledWithBlack } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    vi.spyOn(comp, 'emitEvent')
    let res = -1
    comp.addEventListener(ScratchEvents.PERCENTAGE_UPDATE, (e: CustomEvent) => (res = e.detail))

    // Act
    comp.calcAreaCleared()

    // Assert
    expect(comp.emitEvent).toBeCalledTimes(1)
    expect(res).toEqual(0)

    // Arrange
    // Pixel 0 (first sample) stays opaque, pixel 146 (second sample) and beyond are cleared -> 1 of 2 samples cleared.
    const halfBlackHalfCleared = new Array(800).fill(0)
    for (let i = 3; i < allFilledWithBlack.length; i += 4) {
      if (i >= 4 * 146) break
      halfBlackHalfCleared.splice(i, 1, 255)
    }
    imageData = { data: halfBlackHalfCleared } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    // Act
    comp.calcAreaCleared()

    // Assert
    expect(comp.emitEvent).toBeCalledTimes(2)
    expect(res).toEqual(50)

    // Arrange
    const allCleared = new Array(800).fill(0)
    imageData = { data: allCleared } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    // Act
    comp.calcAreaCleared()

    // Assert
    expect(comp.emitEvent).toBeCalledTimes(3)
    expect(res).toEqual(100)
  })

  it('does not emit NaN when calculating the cleared area without any pixel data', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch percentage-update><p>Scratch!</p></wc-scratch>`)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)
    vi.spyOn(comp.context!, 'getImageData').mockImplementationOnce(() => ({ data: new Uint8ClampedArray(0) }) as unknown as ImageData)
    let res = -1
    comp.addEventListener(ScratchEvents.PERCENTAGE_UPDATE, (e: CustomEvent<number>) => (res = e.detail))

    // Act
    comp.calcAreaCleared()

    // Assert
    expect(Number.isNaN(res)).toBe(false)
    expect(res).toEqual(0)
  })

  it.each([false, true])('can fill the component with percentage-update: %s', async (param) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch ?percentage-update=${param}><p>Scratch!</p></wc-scratch>`)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)
    comp.context!.canvas.width = 5
    comp.context!.canvas.height = 10

    const imageDataSpy = vi.spyOn(comp.context!, 'getImageData')
    const imageData = { data: new Uint8ClampedArray(900).fill(255) } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    const spy = vi.spyOn(comp.context!, 'fillRect')
    const calcSpy = vi.spyOn(comp, 'emitEvent')

    // Act
    comp.fillArea()

    // Assert
    expect(spy).toBeCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(0, 0, 5, 10)
    expect(calcSpy).toBeCalledTimes(param ? 1 : 0)
    if (param) expect(calcSpy).toHaveBeenCalledWith(ScratchEvents.PERCENTAGE_UPDATE, 0)
  })

  it('fills the canvas again after it was cleared', async () => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    const context = comp.context!
    context.canvas.width = 10
    context.canvas.height = 10
    const alphaAt00 = (): number => context.getImageData(0, 0, 1, 1).data[3]

    comp.fillArea()
    expect(alphaAt00()).toBe(255)

    comp.clearArea()
    expect(alphaAt00()).toBe(0)
    expect(context.globalCompositeOperation).toBe('source-over')

    // Act
    comp.fillArea()

    // Assert
    expect(alphaAt00()).toBe(255)
    expect(context.globalCompositeOperation).toBe('source-over')
  })

  it.each([false, true])('can clear the component with percentage-update: %s', async (param) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch ?percentage-update=${param}><p>Scratch!</p></wc-scratch>`)
    expect(comp.context).toBeInstanceOf(CanvasRenderingContext2D)
    comp.context!.canvas.width = 10
    comp.context!.canvas.height = 5

    const imageDataSpy = vi.spyOn(comp.context!, 'getImageData')
    const imageData = { data: new Uint8ClampedArray(900).fill(255) } as unknown as ImageData
    imageDataSpy.mockImplementationOnce(() => (imageData))

    const spy = vi.spyOn(comp.context!, 'fillRect')
    const calcSpy = vi.spyOn(comp, 'emitEvent')

    // Act
    comp.clearArea()

    // Assert
    expect(spy).toBeCalledTimes(1)
    expect(spy).toHaveBeenCalledWith(0, 0, 10, 5)
    expect(calcSpy).toBeCalledTimes(param ? 1 : 0)
    if (param) expect(calcSpy).toHaveBeenCalledWith(ScratchEvents.PERCENTAGE_UPDATE, 100)
  })

  it('returns the scratch-source image element when one is set', async () => {
    // Arrange & Act
    const comp = await fixture<Scratch>(html`<wc-scratch percentage-update><p>Scratch!</p><img slot="scratch-source" src="any" /></wc-scratch>`)

    // Assert
    expect(comp.scratchSourceImage).toBeInstanceOf(HTMLImageElement)
  })

  it('returns null as scratch-source image element when none is set', async () => {
    // Arrange & Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)

    // Assert
    expect(comp.scratchSourceImage).toBeNull()
  })

  describe('pointer coordinates while the page is scrolled', () => {
    afterEach(() => {
      window.scrollTo(0, 0)
    })

    it('maps a start position to canvas coordinates when the page is scrolled vertically', async () => {
      // Arrange
      const wrapper = await fixture<HTMLElement>(html`
        <div>
          <div style="height:2000px"></div>
          <wc-scratch><div style="width:200px;height:100px"></div></wc-scratch>
          <div style="height:3000px"></div>
        </div>
      `)
      const comp = wrapper.querySelector<Scratch>('wc-scratch')!
      window.scrollTo(0, 1900)
      expect(window.scrollY).toBe(1900)
      const rect = comp.canvas.getBoundingClientRect()
      expect(rect.top).toBeGreaterThan(0)

      // Act
      comp.handleStart({ x: rect.left + 30, y: rect.top + 40 })

      // Assert
      expect(comp.lastPosition).toEqual({ x: 30, y: 40 })
    })

    it('maps a start position to canvas coordinates when the page is scrolled horizontally', async () => {
      // Arrange
      const wrapper = await fixture<HTMLElement>(html`
        <div style="display:flex">
          <div style="flex:none;width:2000px;height:10px"></div>
          <wc-scratch><div style="width:200px;height:100px"></div></wc-scratch>
          <div style="flex:none;width:3000px;height:10px"></div>
        </div>
      `)
      const comp = wrapper.querySelector<Scratch>('wc-scratch')!
      window.scrollTo(1900, 0)
      expect(window.scrollX).toBe(1900)
      const rect = comp.canvas.getBoundingClientRect()
      expect(rect.left).toBeGreaterThan(0)

      // Act
      comp.handleStart({ x: rect.left + 30, y: rect.top + 40 })

      // Assert
      expect(comp.lastPosition).toEqual({ x: 30, y: 40 })
    })

    it('maps a dispatched mousedown on the canvas to canvas coordinates when the page is scrolled', async () => {
      // Arrange
      const wrapper = await fixture<HTMLElement>(html`
        <div>
          <div style="height:2000px"></div>
          <wc-scratch><div style="width:200px;height:100px"></div></wc-scratch>
          <div style="height:3000px"></div>
        </div>
      `)
      const comp = wrapper.querySelector<Scratch>('wc-scratch')!
      window.scrollTo(0, 1900)
      expect(window.scrollY).toBe(1900)
      const rect = comp.canvas.getBoundingClientRect()

      // Act
      comp.canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: rect.left + 30, clientY: rect.top + 40 }))

      // Assert
      expect(comp.isDrawing).toBe(true)
      expect(comp.lastPosition).toEqual({ x: 30, y: 40 })
    })
  })

  describe('multitouch', () => {
    const createTouch = (comp: Scratch, identifier: number, x: number, y: number): Touch => {
      const { left, top } = comp.canvas.getBoundingClientRect()
      return new Touch({ identifier, target: comp.canvas, clientX: left + x, clientY: top + y })
    }

    it('tracks two simultaneous touches with their own positions', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const first = createTouch(comp, 1, 10, 10)
      const second = createTouch(comp, 2, 50, 60)

      // Act
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first, second], changedTouches: [first, second] }))

      // Assert
      expect(comp.isDrawing).toBe(true)
      expect(comp.activeTouches).toEqual(new Map([[1, { x: 10, y: 10 }], [2, { x: 50, y: 60 }]]))
      expect(scratchSpy).toHaveBeenCalledTimes(2)
      expect(scratchSpy).toHaveBeenNthCalledWith(2, { x: 50, y: 60 }, { x: 50, y: 60 }, true)
    })

    it('does not start a second stroke for a touch that is already tracked', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const first = createTouch(comp, 1, 10, 10)

      // Act
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first], changedTouches: [first] }))
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first], changedTouches: [first] }))

      // Assert
      expect(scratchSpy).toHaveBeenCalledTimes(1)
      expect(comp.activeTouches.size).toBe(1)
    })

    it('moves each touch from its own last position', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const first = createTouch(comp, 1, 10, 10)
      const second = createTouch(comp, 2, 50, 60)
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first, second], changedTouches: [first, second] }))
      const scratchSpy = vi.spyOn(comp, 'scratch')

      // Act
      const movedFirst = createTouch(comp, 1, 20, 12)
      const movedSecond = createTouch(comp, 2, 55, 70)
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [movedFirst, movedSecond], changedTouches: [movedFirst, movedSecond] }))

      // Assert
      expect(scratchSpy).toHaveBeenCalledTimes(2)
      expect(scratchSpy).toHaveBeenNthCalledWith(1, { x: 20, y: 12 }, { x: 10, y: 10 })
      expect(scratchSpy).toHaveBeenNthCalledWith(2, { x: 55, y: 70 }, { x: 50, y: 60 })
      expect(comp.activeTouches).toEqual(new Map([[1, { x: 20, y: 12 }], [2, { x: 55, y: 70 }]]))
    })

    it('keeps drawing with the remaining touch when one touch ends', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const first = createTouch(comp, 1, 10, 10)
      const second = createTouch(comp, 2, 50, 60)
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first, second], changedTouches: [first, second] }))

      // Act
      window.dispatchEvent(new TouchEvent('touchend', { targetTouches: [second], changedTouches: [first] }))

      // Assert
      expect(comp.isDrawing).toBe(true)
      expect([...comp.activeTouches.keys()]).toEqual([2])

      // Arrange
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const movedSecond = createTouch(comp, 2, 60, 60)

      // Act
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [movedSecond], changedTouches: [movedSecond] }))

      // Assert
      expect(scratchSpy).toHaveBeenCalledTimes(1)
      expect(scratchSpy).toHaveBeenCalledWith({ x: 60, y: 60 }, { x: 50, y: 60 })

      // Act
      window.dispatchEvent(new TouchEvent('touchend', { targetTouches: [], changedTouches: [movedSecond] }))

      // Assert
      expect(comp.isDrawing).toBe(false)
      expect(comp.activeTouches.size).toBe(0)
    })

    it('ends only the cancelled touch on touchcancel', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const first = createTouch(comp, 1, 10, 10)
      const second = createTouch(comp, 2, 50, 60)
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first, second], changedTouches: [first, second] }))

      // Act
      window.dispatchEvent(new TouchEvent('touchcancel', { targetTouches: [second], changedTouches: [first] }))

      // Assert
      expect(comp.isDrawing).toBe(true)
      expect([...comp.activeTouches.keys()]).toEqual([2])
    })

    it('ignores moves of touches that never started on the canvas', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const first = createTouch(comp, 1, 10, 10)
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first], changedTouches: [first] }))
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const stranger = createTouch(comp, 3, 80, 80)

      // Act
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [stranger], changedTouches: [stranger] }))

      // Assert
      expect(scratchSpy).not.toHaveBeenCalled()
      expect(comp.activeTouches.has(3)).toBe(false)
    })

    it('calculates the cleared area once per touchmove event with multiple touches', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch percentage-update><p>Scratch!</p></wc-scratch>`)
      const first = createTouch(comp, 1, 10, 10)
      const second = createTouch(comp, 2, 50, 60)
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first, second], changedTouches: [first, second] }))
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const calcSpy = vi.spyOn(comp, 'calcAreaCleared')

      // Act
      const movedFirst = createTouch(comp, 1, 20, 12)
      const movedSecond = createTouch(comp, 2, 55, 70)
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [movedFirst, movedSecond], changedTouches: [movedFirst, movedSecond] }))

      // Assert
      expect(scratchSpy).toHaveBeenCalledTimes(2)
      expect(calcSpy).toHaveBeenCalledTimes(1)
    })

    it('keeps single touch behavior: start, move and end', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const touch = createTouch(comp, 1, 10, 10)

      // Act
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [touch], changedTouches: [touch] }))

      // Assert
      expect(comp.isDrawing).toBe(true)
      expect(scratchSpy).toHaveBeenCalledTimes(1)
      expect(scratchSpy).toHaveBeenLastCalledWith({ x: 10, y: 10 }, { x: 10, y: 10 }, true)

      // Act
      const moved = createTouch(comp, 1, 30, 40)
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [moved], changedTouches: [moved] }))

      // Assert
      expect(comp.isDrawing).toBe(true)
      expect(scratchSpy).toHaveBeenCalledTimes(2)
      expect(scratchSpy).toHaveBeenLastCalledWith({ x: 30, y: 40 }, { x: 10, y: 10 })

      // Act
      window.dispatchEvent(new TouchEvent('touchend', { targetTouches: [], changedTouches: [moved] }))

      // Assert
      expect(comp.isDrawing).toBe(false)

      // Act
      const movedAfterEnd = createTouch(comp, 1, 60, 60)
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [movedAfterEnd], changedTouches: [movedAfterEnd] }))

      // Assert
      expect(scratchSpy).toHaveBeenCalledTimes(2)
      expect(comp.activeTouches.size).toBe(0)
    })

    it('clears all active touches when it is removed from the DOM', async () => {
      // Arrange
      const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
      const first = createTouch(comp, 1, 10, 10)
      const second = createTouch(comp, 2, 50, 60)
      comp.canvas.dispatchEvent(new TouchEvent('touchstart', { targetTouches: [first, second], changedTouches: [first, second] }))
      const scratchSpy = vi.spyOn(comp, 'scratch')
      const movedFirst = createTouch(comp, 1, 20, 12)
      const movedSecond = createTouch(comp, 2, 55, 70)

      // Act
      comp.remove()

      // Assert
      expect(comp.isDrawing).toBe(false)

      // Act
      window.dispatchEvent(new TouchEvent('touchmove', { targetTouches: [movedFirst, movedSecond], changedTouches: [movedFirst, movedSecond] }))

      // Assert
      expect(scratchSpy).not.toHaveBeenCalled()
      expect(comp.activeTouches.size).toBe(0)
    })
  })
})
