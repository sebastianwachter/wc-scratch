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
  html
} from '@open-wc/testing-helpers'

import '../src/scratch/scratch'
import type { Scratch } from '../src/scratch/scratch'

const WIDTH = 40
const HEIGHT = 20

const createPngDataUri = (colour: string): string => {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 4
  const context = canvas.getContext('2d')!
  context.fillStyle = colour
  context.fillRect(0, 0, 4, 4)
  return canvas.toDataURL('image/png')
}

const pixelAt = (comp: Scratch, x: number, y: number): number[] => {
  const context = comp.context!
  return Array.from(context.getImageData(x, y, 1, 1).data)
}

describe('wc-scratch scratch-source <img>', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    fixtureCleanup()
  })

  it('draws an already loaded scratch-source image onto the canvas when attached', async () => {
    // Arrange
    const img = document.createElement('img')
    img.slot = 'scratch-source'
    img.src = createPngDataUri('#ff0000')
    await img.decode()
    expect(img.complete).toBe(true)

    const drawImageSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage')

    // Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${WIDTH}px; height: ${HEIGHT}px">Scratch!</p>${img}</wc-scratch>`)

    // Assert
    expect(drawImageSpy).toHaveBeenCalledTimes(1)
    expect(drawImageSpy).toHaveBeenCalledWith(img, 0, 0)
    expect(pixelAt(comp, 0, 0)).toEqual([255, 0, 0, 255])
    expect(pixelAt(comp, WIDTH - 1, HEIGHT - 1)).toEqual([0, 0, 0, 0])
  })

  it('draws the scratch-source image onto the canvas once it finishes loading', async () => {
    // Arrange
    const img = document.createElement('img')
    img.slot = 'scratch-source'
    img.src = createPngDataUri('#00ff00')
    expect(img.complete).toBe(false)

    const drawImageSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage')

    // Act
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${WIDTH}px; height: ${HEIGHT}px">Scratch!</p>${img}</wc-scratch>`)
    await vi.waitFor(() => expect(drawImageSpy).toHaveBeenCalledTimes(1))

    // Assert
    expect(drawImageSpy).toHaveBeenCalledTimes(1)
    expect(drawImageSpy).toHaveBeenCalledWith(img, 0, 0)
    expect(pixelAt(comp, 0, 0)).toEqual([0, 255, 0, 255])
    expect(pixelAt(comp, WIDTH - 1, HEIGHT - 1)).toEqual([0, 0, 0, 0])
  })

  it('draws the scratch-source image with source-over even if scratching happened before it loaded', async () => {
    // Arrange
    const img = document.createElement('img')
    img.slot = 'scratch-source'
    img.src = createPngDataUri('#ff0000')
    await img.decode()
    const comp = await fixture<Scratch>(html`<wc-scratch><p style="width: ${WIDTH}px; height: ${HEIGHT}px">Scratch!</p></wc-scratch>`)
    comp.scratch({ x: 0, y: 0 })

    // Act
    comp.handleScratchSourceImageLoad(comp.context!, img)

    // Assert
    expect(pixelAt(comp, 0, 0)).toEqual([255, 0, 0, 255])
  })

  it('draws the scratch-source image only once per fillArea call', async () => {
    // Arrange
    const img = document.createElement('img')
    img.slot = 'scratch-source'
    img.src = createPngDataUri('#0000ff')
    const drawImageSpy = vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage')
    await fixture<Scratch>(html`<wc-scratch><p style="width: ${WIDTH}px; height: ${HEIGHT}px">Scratch!</p>${img}</wc-scratch>`)
    await vi.waitFor(() => expect(drawImageSpy).toHaveBeenCalledTimes(1))

    // Act: a second load event must not draw again.
    img.dispatchEvent(new Event('load'))

    // Assert
    expect(drawImageSpy).toHaveBeenCalledTimes(1)
  })
})
