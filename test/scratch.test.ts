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

  it.each([false, true])('should scroll the view when touching', async (param) => {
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

  it.each([Object.values(ScratchEvents)])('can emit event: %s', async (name) => {
    // Arrange
    const comp = await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)
    const eventPromise = oneEvent(comp, name) as Promise<CustomEvent<number>>

    // Act
    comp.emitEvent(name, 10)

    // Assert
    const event = await eventPromise
    expect(event.detail).toEqual(10)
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

  it.each([false, true])('sets the scratch source image element when set: %s', async (param) => {
    // Arrange & Act
    const comp = param
      ? await fixture<Scratch>(html`<wc-scratch percentage-update><p>Scratch!</p><img slot="scratch-source" src="any" /></wc-scratch>`)
      : await fixture<Scratch>(html`<wc-scratch><p>Scratch!</p></wc-scratch>`)

    // Assert
    if (param) {
      expect(comp.scratchSourceImage).toBeInstanceOf(HTMLImageElement)
    } else {
      expect(comp.scratchSourceImage).toBeNull()
    }
  })
})
