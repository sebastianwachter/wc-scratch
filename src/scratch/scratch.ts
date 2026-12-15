import styles from './style.css?raw'

const template = document.createElement('template')
template.innerHTML = `<style>${styles}</style><div><slot></slot><slot name="scratch-source"></slot><canvas></canvas></div>`

enum ScratchAttributes {
  BRUSH_SIZE = 'brush-size',
  BRUSH_SHAPE = 'brush-shape',
  SCRATCH_COLOR = 'scratch-color',
  PERCENTAGE_UPDATE = 'percentage-update'
}

export enum ScratchEvents {
  PERCENTAGE_UPDATE = 'percentage-update'
}

export interface Vector {
  x: number
  y: number
}

/**
 * A custom Scratch Card component extending HTMLElement.
 * @class Scratch
 * @extends {HTMLElement}
 */
export class Scratch extends HTMLElement {
  /**
   * Observed attributes for the custom element.
   * @static
   * @returns {Array<ScratchAttributes>} An array of observed attribute names.
   */
  static get observedAttributes (): ScratchAttributes[] {
    return [ScratchAttributes.BRUSH_SIZE,
      ScratchAttributes.BRUSH_SHAPE,
      ScratchAttributes.SCRATCH_COLOR,
      ScratchAttributes.PERCENTAGE_UPDATE]
  }

  /**
   * Local reference of the component's canvas element.
   * @private {HTMLCanvasElement}
   */
  canvas: HTMLCanvasElement

  /**
   * Local reference of the component's content that should be hidden by the canvas.
   * @private {HTMLSlotElement}
   */
  slotRef: HTMLSlotElement

  /**
   * The 2D context of the component's canvas. Can be null when it is not yet initialized.
   * @private {CanvasRenderingContext2D|null}
   */
  context: CanvasRenderingContext2D | null

  /**
   * A Vector defining the x and y coordinates of the last input - used for drawing a line between these values and the new input values.
   * @private {Vector}
   */
  lastPosition: Vector

  /**
   * Flag that determines if a drawing process is currently happening.
   * @private {boolean}
   */
  isDrawing: boolean = false

  /**
   * Canvas-relative position of every touch that is currently scratching, keyed by Touch.identifier.
   * @private {Map<number, Vector>}
   */
  activeTouches: Map<number, Vector> = new Map()

  /**
   * Abort controller whose signal removes the window level event listeners.
   * @private {AbortController|null}
   */
  connectionController: AbortController | null = null

  /**
   * Creates an instance of Scratch and initializes the local references as well as registers the mouse and touch event handlers.
   */
  constructor () {
    super()

    const shadowRoot = this.attachShadow({ mode: 'open' })
    shadowRoot.appendChild(template.content.cloneNode(true))

    this.canvas = shadowRoot.querySelector('canvas')!
    this.slotRef = shadowRoot.querySelector('slot')!
    this.context = this.canvas.getContext('2d')
    this.lastPosition = { x: 0, y: 0 }

    this.canvas.addEventListener('mousedown', ({ clientX, clientY }: MouseEvent) => this.handleStart({ x: clientX, y: clientY }), false)
    this.canvas.addEventListener('touchstart', ({ targetTouches }: TouchEvent) => {
      for (const { identifier, clientX, clientY } of Array.from(targetTouches)) {
        if (!this.activeTouches.has(identifier)) this.handleStart({ x: clientX, y: clientY }, identifier)
      }
    }, false)
  }

  /**
   * Lifecycle callback that gets invoked when the element is appended to the DOM. The slot should be populated at this point.
   * Uses the slot's width and height values to set the canvas' size to hide the slot. Also fills the canvas initially with the defined color.
   */
  connectedCallback (): void {
    this.connectionController?.abort()
    this.connectionController = new AbortController()
    const { signal } = this.connectionController
    window.addEventListener('mousemove', ({ clientX, clientY }: MouseEvent) => this.handleMove({ x: clientX, y: clientY }), { signal })
    window.addEventListener('mouseup', () => this.handleEnd(), { signal })
    window.addEventListener('touchmove', (e: TouchEvent) => {
      if (e.targetTouches.length === 0) return
      if (this.isDrawing) e.preventDefault()
      let moved = false
      for (const { identifier, clientX, clientY } of Array.from(e.targetTouches)) {
        moved = this.handleMove({ x: clientX, y: clientY }, identifier, false) || moved
      }
      if (moved && this.percentageUpdate) this.calcAreaCleared()
    }, { passive: false, signal })
    const handleTouchEnd = (e: TouchEvent): void => this.handleEnd(Array.from(e.changedTouches, ({ identifier }) => identifier))
    window.addEventListener('touchcancel', handleTouchEnd, { signal })
    window.addEventListener('touchend', handleTouchEnd, { signal })

    const slotChild: Element | undefined = this.slotRef.assignedElements()[0]
    const { width, height } = (slotChild ?? this).getBoundingClientRect()
    const newWidth = Math.floor(width)
    const newHeight = Math.floor(height)
    const devicePixelRatio = window.devicePixelRatio || 1
    const deviceWidth = newWidth > 0 ? Math.max(1, Math.round(newWidth * devicePixelRatio)) : 0
    const deviceHeight = newHeight > 0 ? Math.max(1, Math.round(newHeight * devicePixelRatio)) : 0
    this.canvas.style.width = `${newWidth}px`
    this.canvas.width = deviceWidth
    this.canvas.style.height = `${newHeight}px`
    this.canvas.height = deviceHeight
    this.context = this.canvas.getContext('2d', { willReadFrequently: this.percentageUpdate })
    const scaleX = newWidth > 0 ? this.canvas.width / newWidth : 1
    const scaleY = newHeight > 0 ? this.canvas.height / newHeight : 1
    this.context?.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    this.fillArea()
  }

  /**
   * Lifecycle callback that gets invoked when the element is removed from the DOM.
   * Removes the window level event listeners and resets the drawing state.
   */
  disconnectedCallback (): void {
    this.connectionController?.abort()
    this.connectionController = null
    this.isDrawing = false
    this.activeTouches.clear()
  }

  /**
   * Lifecycle callback that gets invoked when the attribute of the element changes.
   * Reinitializes the canvas' context when ScratchAttributes.PERCENTAGE_UPDATE is toggled.
   * @param {string} name - Name of the attribute that changed.
   */
  attributeChangedCallback (name: string): void {
    if (name === ScratchAttributes.PERCENTAGE_UPDATE) this.context = this.canvas.getContext('2d', { willReadFrequently: this.percentageUpdate })
  }

  /**
   * Gets the value of the ScratchAttributes.BRUSH_SIZE attribute and parses it as a number.
   * @returns {number}
   */
  get brushSize (): number {
    const size = Number.parseFloat(this.getAttribute(ScratchAttributes.BRUSH_SIZE) ?? '10')
    return Number.isFinite(size) && size > 0 ? size : 10
  }

  /**
   * Gets the value of the ScratchAttributes.BRUSH_SHAPE attribute and parses it as a valid CanvasLineJoin.
   * @returns {CanvasLineJoin}
   */
  get brushShape (): CanvasLineJoin {
    let shape = this.getAttribute(ScratchAttributes.BRUSH_SHAPE) ?? 'round'
    if (shape !== 'bevel' && shape !== 'miter' && shape !== 'round') shape = 'round'
    return shape as CanvasLineJoin
  }

  /**
   * Gets the value of the ScratchAttributes.SCRATCH_COLOR attribute and parses it as a valid CSS color.
   * @returns {string}
   */
  get scratchColor (): string {
    let color = this.getAttribute(ScratchAttributes.SCRATCH_COLOR) ?? '#000000'
    if (!CSS.supports('color', color)) color = '#000000'
    return color
  }

  /**
   * Gets whether ScratchAttributes.PERCENTAGE_UPDATE is present on the element or not.
   * @returns {boolean}
   */
  get percentageUpdate (): boolean {
    return this.hasAttribute(ScratchAttributes.PERCENTAGE_UPDATE)
  }

  /**
   * Gets the offset of the canvas element from the top.
   * @private
   * @returns {number}
   */
  get offsetTop (): number {
    const { top } = this.canvas.getBoundingClientRect()
    return top
  }

  /**
   * Gets the offset of the canvas element from the left.
   * @private
   * @returns {number}
   */
  get offsetLeft (): number {
    const { left } = this.canvas.getBoundingClientRect()
    return left
  }

  /**
   * Gets the scratch source image data.
   * @returns {HTMLImageElement | null} returns HTMLImageElement if the scratch source is set using an <img> else returns null.
   */
  get scratchSourceImage (): HTMLImageElement | null {
    const scratchSource = this.querySelector('img[slot="scratch-source"]') as HTMLImageElement
    if (scratchSource === null) return null
    return scratchSource
  }

  /**
   * Handles an event type agnostic input start event.
   * @param {Vector} { x, y } The x and y coordinates where the start event is triggered.
   * @param {number} [identifier] The Touch.identifier of the touch that started. Omit for mouse input.
   * @returns {void}
   */
  handleStart ({ x, y }: Vector, identifier?: number): void {
    const position = { x: x - this.offsetLeft, y: y - this.offsetTop }
    if (identifier === undefined) {
      this.lastPosition = position
      this.scratch(position)
    } else {
      this.activeTouches.set(identifier, position)
      this.scratch(position, position, true)
    }
    this.isDrawing = true
    if (this.percentageUpdate) this.calcAreaCleared()
  }

  /**
   * Handles an event type agnostic input move event.
   * @param {Vector} { x, y } The x and y coordinates where the move event is triggered.
   * @param {number} [identifier] The Touch.identifier of the touch that moved. Omit for mouse input.
   * @param {boolean} [updateArea] Whether to recalculate the cleared area when percentageUpdate is set. Defaults to true.
   * @returns {boolean} true if the input was scratched, false if it was ignored.
   */
  handleMove ({ x, y }: Vector, identifier?: number, updateArea: boolean = true): boolean {
    if (!this.isDrawing) return false
    const position = { x: x - this.offsetLeft, y: y - this.offsetTop }
    if (identifier === undefined) {
      this.scratch(position)
    } else {
      const from = this.activeTouches.get(identifier)
      if (from === undefined) return false
      this.activeTouches.set(identifier, position)
      this.scratch(position, from)
    }
    if (updateArea && this.percentageUpdate) this.calcAreaCleared()
    return true
  }

  /**
   * Handles an event type agnostic input end or cancelled event.
   * Mouse: ends the current mouse stroke.
   * Touch: ends the specified touches. Drawing continues while other touches are still active.
   * @param {number[]} [identifiers] The Touch.identifier values of the touches that ended or were cancelled.
   * @returns {void}
   */
  handleEnd (identifiers?: number[]): void {
    if (identifiers === undefined) {
      this.isDrawing = this.activeTouches.size > 0
      return
    }
    let removed = false
    for (const identifier of identifiers) removed = this.activeTouches.delete(identifier) || removed
    if (removed) this.isDrawing = this.activeTouches.size > 0
  }

  /**
   * Fills the canvas with the defined color or scratch-source image.
   * @returns {void}
   */
  fillArea (): void {
    if (this.context === null) return
    this.context.globalCompositeOperation = 'source-over'
    if (this.scratchSourceImage === null) {
      const { width, height } = this.context.canvas
      this.context.fillStyle = this.scratchColor
      this.context.save()
      this.context.setTransform(1, 0, 0, 1, 0, 0)
      this.context.fillRect(0, 0, width, height)
      this.context.restore()
    } else {
      // I don't know how to write a test for this case :()
      const context = this.context
      const scratchSourceImage = this.scratchSourceImage
      if (this.scratchSourceImage.complete) {
        this.handleScratchSourceImageLoad(context, scratchSourceImage)
        return
      }
      this.scratchSourceImage.addEventListener('load', () => this.handleScratchSourceImageLoad(context, scratchSourceImage), { once: true })
    }
    if (this.percentageUpdate) this.emitEvent(ScratchEvents.PERCENTAGE_UPDATE, 0)
  }

  /**
   * Handles the on load of the scratch source image event and draws that image
   * ontop of the canvas.
   * @returns {void}
   */
  handleScratchSourceImageLoad (context: CanvasRenderingContext2D, scratchSourceImage: HTMLImageElement): void {
    context.globalCompositeOperation = 'source-over'
    context.drawImage(scratchSourceImage, 0, 0)
  }

  /**
   * Clears the canvas.
   * @returns {void}
   */
  clearArea (): void {
    if (this.context === null) return
    const { width, height } = this.context.canvas
    this.context.globalCompositeOperation = 'destination-out'
    this.context.save()
    this.context.setTransform(1, 0, 0, 1, 0, 0)
    this.context.fillRect(0, 0, width, height)
    this.context.restore()
    this.context.globalCompositeOperation = 'source-over'
    if (this.percentageUpdate) this.emitEvent(ScratchEvents.PERCENTAGE_UPDATE, 100)
  }

  /**
   * Clears the color off the canvas at the given coordinates.
   * @param {Vector} { x, y } The coordinates at which color should be cleared off.
   * @param {Vector} [from] The coordinates the stroke starts from. Defaults to the last position.
   * @param {boolean} [isStart] Whether this is the first point of a stroke.
   * @returns {void}
   */
  scratch ({ x, y }: Vector, from: Vector = this.lastPosition, isStart: boolean = !this.isDrawing): void {
    if (this.context === null) return
    this.context.beginPath()
    this.context.globalCompositeOperation = 'destination-out'
    this.context.lineWidth = this.brushSize
    this.context.lineJoin = this.brushShape
    this.context.moveTo(from.x, from.y)
    if (isStart) this.context.lineTo(x + 0.1, y + 0.1)
    else this.context.lineTo(x, y)
    this.context.closePath()
    this.context.stroke()
    this.lastPosition = { x, y }
  }

  /**
   * Calculates the current percentage of cleared pixels from the canvas' ImageData. To keep it cheap, only every
   * 146th alpha value (every 146th pixel) is sampled, so the result is an approximation.
   * @returns {void}
   */
  calcAreaCleared (): void {
    if (this.context === null) return
    const { width, height } = this.context.canvas
    if (width === 0 || height === 0) {
      this.emitEvent(ScratchEvents.PERCENTAGE_UPDATE, 0)
      return
    }
    const { data } = this.context.getImageData(0, 0, width, height)
    /*
     * Data is an array that contains quadruples of RGBA values -> for the cleared area calculation we are
     * only interested in the alpha channel (0 = transparent / 255 = fully visible) of this quadrupel.
     * The alpha value of the k-th quadrupel lives at data[4k + 3], so it is read directly without building an intermediate array.
     */
    const alphaCount = Math.max(0, Math.ceil((data.length - 3) / 4))
    const chunkSize = 146
    const totalChunks = Math.ceil(alphaCount / chunkSize)
    if (totalChunks === 0) {
      this.emitEvent(ScratchEvents.PERCENTAGE_UPDATE, 0)
      return
    }
    let clearedChunks = 0
    for (let i = 0; i < alphaCount; i += chunkSize) {
      if (data[i * 4 + 3] === 0) clearedChunks += 1
    }
    const percentage = Math.round((clearedChunks / totalChunks) * 100)
    this.emitEvent(ScratchEvents.PERCENTAGE_UPDATE, percentage)
  }

  /**
   * Takes an Uint8ClampedArray and a number -> returns a new array that consists of every nth entry
   * in the given array.
   * @param {Uint8ClampedArray} source The source Uint8ClampedArray
   * @param {number} n The nth index as its a quadruple only numbers 0, 1, 2 and 3 are allowed
   */
  getArrayWithValueOfQuadrupleAtNthIndex (source: Uint8ClampedArray | number[], n: number): number[] {
    const arr = []
    for (let i = n; i < source.length; i = i + 4) {
      arr.push(source[i])
    }
    return arr
  }

  /**
   * Emits given event with given payload.
   * @param {ScratchEvents} eventType The name of the event that should be emitted.
   * @param {number} payload The payload for the emitted event.
   */
  emitEvent (eventType: ScratchEvents, payload: number): void {
    const event = new CustomEvent(eventType, { detail: payload })
    this.dispatchEvent(event)
  }
}

customElements.define('wc-scratch', Scratch)

declare global {
  interface HTMLElementTagNameMap {
    'wc-scratch': Scratch
  }
}

declare global {
  interface HTMLElementEventMap {
    'percentage-update': CustomEvent<number>
  }
}
