import { afterEach, describe, expect, it, vi } from 'vitest'
import { fixture, fixtureCleanup, html } from '@open-wc/testing-helpers'

import { Scratch, ScratchEvents } from '../src/scratch/scratch'

const CSS_WIDTH = 40
const CSS_HEIGHT = 20

const setDevicePixelRatio = (value: number | undefined): void => {
  vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(value as number)
}

const rgbaAt = (comp: Scratch, x: number, y: number): number[] => Array.from(comp.context!.getImageData(x, y, 1, 1).data)
const alphaAt = (comp: Scratch, x: number, y: number): number => rgbaAt(comp, x, y)[3]

const alphaAtCss = (comp: Scratch, dpr: number, x: number, y: number): number => alphaAt(comp, Math.floor(x * dpr), Math.floor(y * dpr))

const sweepMiddleBand = (comp: Scratch): void => {
  const rect = comp.canvas.getBoundingClientRect()
  comp.handleStart({ x: rect.left, y: rect.top + 10 })
  comp.handleMove({ x: rect.left + CSS_WIDTH, y: rect.top + 10 })
  comp.handleEnd()
}

const createPngDataUri = (colour: string): string => {
  const canvas = document.createElement('canvas')
  canvas.width = CSS_WIDTH
  canvas.height = CSS_HEIGHT
  const context = canvas.getContext('2d')!
  context.fillStyle = colour
  context.fillRect(0, 0, CSS_WIDTH, CSS_HEIGHT)
  return canvas.toDataURL('image/png')
}

describe('wc-scratch device pixel ratio', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    fixtureCleanup()
  })

  it.each([
    { dpr: 1, cssWidth: 40, cssHeight: 20, width: 40, height: 20 },
    { dpr: 2, cssWidth: 40, cssHeight: 20, width: 80, height: 40 },
    { dpr: 3, cssWidth: 40, cssHeight: 20, width: 120, height: 60 },
    { dpr: 1.5, cssWidth: 40, cssHeight: 20, width: 60, height: 30 },
    { dpr: 1.5, cssWidth: 41, cssHeight: 21, width: 62, height: 32 },
    { dpr: 0.5, cssWidth: 40, cssHeight: 20, width: 20, height: 10 },
    { dpr: 0.25, cssWidth: 1, cssHeight: 1, width: 1, height: 1 }
  ])('sizes the backing store to $width x $height for $cssWidth x $cssHeight CSS px at dpr $dpr, without changing the layout', async ({ dpr, cssWidth, cssHeight, width, height }) => {
    // Arrange
    setDevicePixelRatio(dpr)

    // Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${cssWidth}px; height: ${cssHeight}px">Scratch!</p></wc-scratch>`)

    // Assert
    expect(comp.canvas.width).toBe(width)
    expect(comp.canvas.height).toBe(height)
    expect(comp.canvas.style.width).toBe(`${cssWidth}px`)
    expect(comp.canvas.style.height).toBe(`${cssHeight}px`)
    const rect = comp.canvas.getBoundingClientRect()
    expect(rect.width).toBe(cssWidth)
    expect(rect.height).toBe(cssHeight)

    // Assert
    comp.clearArea()
    expect(alphaAt(comp, width - 1, height - 1)).toBe(0)
    comp.fillArea()
    expect(rgbaAt(comp, width - 1, height - 1)).toEqual([0, 0, 0, 255])
    expect(alphaAt(comp, 0, 0)).toBe(255)
  })

  it.each([1, 1.5, 2, 3])('maps CSS strokes and brush size onto device pixels at dpr %s, and reports progress', async (dpr) => {
    // Arrange
    setDevicePixelRatio(dpr)
    const comp = await fixture<Scratch>(html`<wc-scratch percentage-update><p style="width: ${CSS_WIDTH}px; height: ${CSS_HEIGHT}px">Scratch!</p></wc-scratch>`)
    const emitted: number[] = []
    comp.addEventListener(ScratchEvents.PERCENTAGE_UPDATE, (e: Event) => emitted.push((e as CustomEvent<number>).detail))

    // Act
    sweepMiddleBand(comp)

    // Assert
    expect(alphaAtCss(comp, dpr, 20, 10)).toBe(0)
    expect(alphaAtCss(comp, dpr, 20, 4)).toBe(255)
    expect(alphaAtCss(comp, dpr, 20, 16)).toBe(255)
    expect(Math.abs(emitted[emitted.length - 1] - 50)).toBeLessThanOrEqual(5)
  })

  it('reads the device pixel ratio again on reconnect', async () => {
    // Arrange
    setDevicePixelRatio(1)
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${CSS_WIDTH}px; height: ${CSS_HEIGHT}px">Scratch!</p></wc-scratch>`)
    expect(comp.canvas.width).toBe(CSS_WIDTH)
    const parent = comp.parentElement!
    comp.remove()

    // Act
    setDevicePixelRatio(2)
    parent.appendChild(comp)

    // Assert
    expect(comp.canvas.width).toBe(CSS_WIDTH * 2)
    expect(comp.canvas.height).toBe(CSS_HEIGHT * 2)
    expect(comp.canvas.style.width).toBe(`${CSS_WIDTH}px`)
    expect(alphaAt(comp, 79, 39)).toBe(255)
    sweepMiddleBand(comp)
    expect(alphaAtCss(comp, 2, 20, 10)).toBe(0)
    expect(alphaAtCss(comp, 2, 20, 4)).toBe(255)
  })

  it.each([1, 2])('draws a scratch-source image over the full backing store at dpr %s', async (dpr) => {
    // Arrange
    setDevicePixelRatio(dpr)
    const img = document.createElement('img')
    img.slot = 'scratch-source'
    img.src = createPngDataUri('#ff0000')
    await img.decode()

    // Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${CSS_WIDTH}px; height: ${CSS_HEIGHT}px">Scratch!</p>${img}</wc-scratch>`)

    // Assert
    const { width, height } = comp.canvas
    expect(rgbaAt(comp, 0, 0)).toEqual([255, 0, 0, 255])
    expect(rgbaAt(comp, width - 1, height - 1)).toEqual([255, 0, 0, 255])
  })

  it('falls back to a device pixel ratio of 1 when the reported value is 0', async () => {
    // Arrange
    setDevicePixelRatio(0)

    // Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${CSS_WIDTH}px; height: ${CSS_HEIGHT}px">Scratch!</p></wc-scratch>`)

    // Assert
    expect(comp.canvas.width).toBe(CSS_WIDTH)
    expect(comp.canvas.height).toBe(CSS_HEIGHT)
  })

  it('calculates the cleared area of an empty canvas without throwing', async () => {
    // Arrange
    setDevicePixelRatio(2)
    const comp = await fixture<Scratch>(html`<wc-scratch percentage-update><p style="width: 0; height: 0; margin: 0"></p></wc-scratch>`)
    expect(comp.canvas.width).toBe(0)
    const emitted: number[] = []
    comp.addEventListener(ScratchEvents.PERCENTAGE_UPDATE, (e: Event) => emitted.push((e as CustomEvent<number>).detail))

    // Act
    comp.calcAreaCleared()

    // Assert
    expect(emitted).toEqual([0])
  })
})
