import { withController } from '@snar/lit'
import { Debouncer } from '@vdegenne/debouncer'
import { HighlightManager, NavigationStyle } from '@vdegenne/highlight-manager'
import {
	chatGptMediatorOpen,
	chatGptMediatorUrl,
	cnrtlUrl,
	jishoUrl,
} from '@vdegenne/links'
import { speakEnglish } from '@vdegenne/speech'
import { hasSomeJapanese } from 'asian-regexps'
import { visibilityCheck } from 'html-vision/visibility.js'
import { css, html } from 'lit'
import { withStyles } from 'lit-with-styles'
import { customElement, property, query, queryAll } from 'lit/decorators.js'
import { playClick } from '../assets/assets.js'
import { NEW_LINE } from '../constants.js'
import { fullscreenElement } from '../fullscreen-element.js'
import { indexesHistory } from '../indexesHistory.js'
import { kuromoji } from '../kuromoji/index.js'
import { Language } from '../lang.js'
import { toast } from '../snackbar.js'
import { stateless } from '../stateless.js'
import { store } from '../store.js'
import {
	findOccurrences,
	getCharType,
	getSpecialBoundaries,
	getTextInfo,
	getWordBoundaries,
	splitLetters,
} from '../text-logic.js'
import { hideTooltip } from '../tool-tip.js'
import { playTTS, ttsPlayer } from '../tts.js'
import {
	copyToClipboard,
	getFirstVisibleElement,
	getLastVisibleElement,
} from '../utils.js'
import { PageElement } from './PageElement.js'

declare global {
	interface HTMLElementTagNameMap {
		'page-main': PageMain
	}
}

@customElement('page-main')
@withController(store)
@withStyles(css`
	.letter[highlight1] {
		background-color: #caca00;
		background-color: var(--md-sys-color-secondary-container);
		background-color: var(--md-sys-color-outline);
		background-color: var(--md-sys-color-outline-variant);
		background-color: var(--md-sys-color-primary);
		background-color: var(--md-sys-color-primary-container);
		color: #ff0000;
		color: #ab9a00;
		color: var(--md-sys-color-on-secondary-container);
		color: var(--md-sys-color-inverse-on-surface);
		color: var(--md-sys-color-on-surface);
		color: var(--md-sys-color-on-primary);
		color: var(--md-sys-color-on-primary-container);

		background-color: var(--md-sys-color-surface-container-highest);
		color: var(--md-sys-color-on-surface-container);

		background-color: var(--md-sys-color-primary);
		color: var(--md-sys-color-on-primary);

		background-color: var(--md-sys-color-secondary-container);
		color: var(--md-sys-color-on-secondary-container);
	}

	:host([special]) .letter[highlight1] {
		background-color: var(--md-sys-color-tertiary-container);
		color: var(--md-sys-color-on-tertiary-container);
		background-color: var(--md-sys-color-secondary-container);
		color: var(--md-sys-color-on-secondary-container);

		background-color: var(--md-sys-color-tertiary-container);
		color: var(--md-sys-color-on-tertiary-container);
	}

	.letters {
		font-size: var(--font-size-px);
		font-weight: var(--font-weight);
	}

	/* SINGLE highlighted element */
	.letter[highlight1]:not(:has(~ .letter[highlight1])):not(
			.letter[highlight1] ~ .letter[highlight1]
		) {
		border-radius: 5px;
	}

	/* FIRST in a group */
	.letter[highlight1]:not(.letter[highlight1] ~ .letter[highlight1]) {
		border-radius: 5px 0 0 5px;
	}

	/* LAST in a group */
	.letter[highlight1]:not(:has(~ .letter[highlight1])) {
		border-radius: 0 5px 5px 0;
	}

	.newline {
		color: var(--md-sys-color-outline);
		opacity: 0.8;
	}
`)
export class PageMain extends PageElement {
	@property({ type: Boolean, reflect: true }) special = false

	// /**
	//  * @deprecated Use `stateless.feedback` instead
	//  */
	// @state() feedback: any = ''

	@queryAll('.letter') letterElements!: HTMLElement[]
	@query('.letter[highlight1]') firstHighlightedLetter?: HTMLDivElement

	getHighlightedLettersRatio() {
		const letters = [...this.letterElements]
		const highlightLetters = letters.filter((l) => l.hasAttribute('highlight1'))
		return highlightLetters.length / letters.length
	}

	isMostHighlighted() {
		// TODO: tweak this value if needed
		return this.getHighlightedLettersRatio() > 0.95
	}

	// firstHighlight = true

	#onHighlightChange = new Debouncer(
		async () => {
			const { content } = this.highlighter.getInfo()
			if (content) {
				// const hiragana = await toHiragana(content)
				// toast({ message: hiragana })
				// fullscreenElement.hiragana = hiragana

				// fullscreenElement.input = content
				// fullscreenElement.updateRemoteInfo.cancel()
				// if (content.length < 15) {
				// 	const info = stateless.remoteInfoMap[content]
				// 	if (info && info.collections) {
				// 		fullscreenElement.updateRemoteInfo.call(content)
				// 	} else {
				// 		fullscreenElement.updateRemoteInfo.debounce(content)
				// 	}
				// }
				//
				// fullscreenElement.hiragana = await toHiragana(content)
			}
		},
		500,
		{ throwOnCancel: false },
	)

	highlighter = new HighlightManager('.letter', {
		navigationStyle: NavigationStyle.RELATIVE_TO,
		relativeOptions: {
			debug: false,
			maxDistance: 5,
			outerOffset: 10,
			dig: { count: 10, step: 20 },
		},
		scroll: {
			if: (is) => !is('fully-visible'),
			block: 'center',
			behavior: 'instant',
		},
		// keep the arrow form to avoid breaking "this"
		onSelectionChange: (info) => {
			playClick()
			// store.startIndex = info.highlightIndexStart
			// store.endIndex = info.highlightIndexEnd
			// console.log(
			// 	'SELECTION CHANGED',
			// 	info.highlightIndexStart,
			// 	info.highlightIndexEnd,
			// 	// info.highlightElement,
			// )
			indexesHistory.saveHighlightIndexes.debounce(
				info.highlightIndexStart,
				info.highlightIndexEnd,
			)

			// await this.updateComplete
			// if (
			// 	this.firstHighlightedLetter &&
			// 	!isVisible(this.firstHighlightedLetter)
			// ) {
			// 	// if (this.firstTime) {
			// 	// this.firstHighlightedLetter.scrollIntoView({
			// 	// 	block: 'center',
			// 	// 	inline: 'center',
			// 	// 	behavior: this.firstTime ? 'smooth' : 'instant',
			// 	// })
			// 	// }
			// }
			// this.firstTime = false

			// this.special = false
			// stateless.feedback = ''
			// const { content } = info
			const content = this.getContent()
			if (content) {
				fullscreenElement.updateRemoteInfo.call('')
				fullscreenElement.input = content
				if (content.length < 15) {
					const info = stateless.remoteInfoMap[content]
					if (info && info.hiragana) {
						fullscreenElement.hiragana = info.hiragana
					}
					if (info && info.collections) {
						// toast('retrieved ')
						fullscreenElement.updateRemoteInfo.call(content)
					} else {
						fullscreenElement.updateRemoteInfo.debounce(content)
					}
				}

				this.#onHighlightChange.debounce()
			}

			// if (this.firstHighlight) {
			// 	const params = new URLSearchParams(location.search)
			// 	if (params.has('full')) {
			// 		this.updateComplete.then(async () => {
			// 			mainPage.selectAll()
			// 			fullscreenElement.show()
			// 		})
			// 	}
			// 	this.firstHighlight = false
			// }

			hideTooltip()
		},

		getInfoMiddleware(info) {
			return {
				content: info.highlightElements
					.map((letter) => {
						// console.log(`"${letter.innerText}"`)
						return letter.classList.contains('newline')
							? '\n'
							: // : letter.innerText?.trim()
								letter.innerText
					})
					.join('')
					.trim(),
			}
		},
	})

	render() {
		const lines = store.input.split('\n').filter((l) => l)
		const isJp = hasSomeJapanese(store.input ?? '')

		return html`<!---->
			${
				!store.input
					? html`<!---->
							<div class="m-12">
								Use ?input=${'<your-text>'} in the url (then use your controller
								to navigate)
							</div>
							<!---->`
					: null
			}
			<div
				class="p-7 leading-normal mb-48 -max-w-7xl w-full mx-auto box-border"
			>
				${lines.map((line, i) => {
					return html`<!-- -->
						<div
							class="flex items-center gap-5 py-4"
							style="${i % 2 === 0 ? 'background-color:rgba(200, 200, 200, 0.06)' : ''}; padding-block: var(--line-vertical-padding-px);"
						>
							<span
								class="line-number text-(--md-sys-color-outline) opacity-70 font-(--font-weight) text-[clamp(12px,var(--font-size-px),28px)]"
								__style="font-size: initial"
								>#${i}</span
							>
							<div class="letters break-all" ?jp="${isJp}">
								${splitLetters(line).map((letter) => {
									const isNewLine = letter === NEW_LINE
									return html`<!-- --><span
											class="letter${isNewLine ? ' newline' : ''}"
											>${isNewLine ? '\\n' : letter}</span
										><!-- -->`
								})}
								${
									false && i !== lines.length - 1
										? html`<span class="letter non-selectable"></span>`
										: null
								}
							</div>
						</div>
						<!-- -->`
				})}
			</div>

			<div
				id="feedback"
				class="fixed top-0 right-0 p-0 text-lg flex items-center gap-2 *:even:text-(--md-sys-color-outline) font-[roboto] bg-(--md-sys-color-surface-container)"
			>
				${stateless.feedback}
			</div>

			<div
				class="fixed bottom-0 right-0 bg-(--md-sys-color-primary-container) px-3 py-1"
				@click="${() => {
					store.bottomRightFeedback = ''
				}}"
			>
				${store.bottomRightFeedback}
			</div>

			${fullscreenElement}
			<!----> `
	}

	async firstUpdated() {
		const params = new URLSearchParams(window.location.search)
		// await sleep(2000)
		let start: number, end: number
		const indexes = await indexesHistory.getHighlightIndexes()
		if (indexes) {
			;[start, end] = indexes
		} else {
			if (params.has('full')) {
				start = 0
				end = store.input.length - 1
			} else {
				start = end = 0
			}
		}

		console.log('HIGHLIGHT FROM MAIN PAGE FIRST UPDATE', start, end)
		this.highlighter.highlight(start, end)
		if (start === 0 && end === store.input.length - 1 && params.has('full')) {
			fullscreenElement.show()
		}
	}

	expandHighlight() {
		const info = this.highlighter.getInfo()
		const letters = stateless.cleanLetters

		const start = info.highlightIndexStart
		const end = info.highlightIndexEnd

		const textInfo = getTextInfo(stateless.finalLetters, {
			cursorPosition: start,
		})

		const currentLine = textInfo.lines[textInfo.currentLineIndex]
		const lineStart = currentLine.firstCharIndex
		const lineEnd = lineStart + currentLine.length - 1

		// If the current line is already selected, select all text.
		if (lineStart === start && lineEnd === end) {
			this.selectAll()
			return
		}

		let next = getSpecialBoundaries(letters, start)

		if (next && next.start === start && next.end === end) {
			next = null
		}

		if (!next) {
			next = getWordBoundaries(letters, start, end)
		}

		if (next.start === start && next.end === end) {
			// Nothing changed, try extending across type boundaries.
			next = getWordBoundaries(letters, start, end, {
				ignoreTypeBoundaries: true,
			})
		}

		if (next.start === start && next.end === end) {
			// Still nothing changed, select the current line.
			next = {
				start: lineStart,
				end: lineEnd,
			}
		}

		this.highlighter.highlight(next.start, next.end)
	}

	selectAll() {
		this.highlighter.highlight(0, store.input.length - 1)
	}

	previous() {
		// const {highlightElement} = this.highlighter.getInfo()
		//
		// if (!isVisible(highlightElement)) {
		// 	const letterElements = [...this.letterElements]
		// 	const lastVisibleElement = getLastVisibleElement(letterElements)
		// 	const index = letterElements.indexOf(lastVisibleElement)
		// 	this.highlighter.highlight(index - 1)
		// 	return
		// }

		this.highlighter.previous()
	}

	next() {
		// const {highlightElements} = this.highlighter.getInfo()
		//
		// const last = highlightElements.pop()
		//
		// if (!isVisible(last)) {
		// 	const letterElements = [...this.letterElements]
		// 	const firstVisibleElement = getFirstVisibleElement(letterElements)
		// 	const index = letterElements.indexOf(firstVisibleElement)
		// 	this.highlighter.highlight(index)
		// 	return
		// }

		this.highlighter.next()
	}

	getTextInfo(cursorPosition?: number) {
		if (!cursorPosition) {
			;({ highlightIndexStart: cursorPosition } = this.highlighter.getInfo())
		}

		const letters = stateless.finalLetters
		return getTextInfo(letters, { cursorPosition })
	}

	previousLine() {
		const { highlightIndexStart, highlightIndexEnd, highlightElement } =
			this.highlighter.getInfo()
		const cursorPosition = highlightIndexStart
		// const textInfo = getTextInfo(store.input, {cursorPosition})
		const textInfo = this.getTextInfo()

		if (visibilityCheck(highlightElement, (is) => !is('partially-visible'))) {
			const letterElements = [...this.letterElements]
			const lastVisibleElement = getLastVisibleElement(letterElements)
			const index = letterElements.indexOf(lastVisibleElement)
			const line = textInfo.lines.find(
				(l) =>
					index >= l.firstCharIndex && index <= l.firstCharIndex + l.length,
			)
			this.highlighter.highlight(line.firstCharIndex)
			return
		}

		if (highlightIndexStart !== highlightIndexEnd) {
			// this.highlighter.highlight(highlightIndexStart, highlightIndexStart)
			// return
		}

		const { lines, currentLineIndex } = textInfo

		const currLine = lines[currentLineIndex]

		const prevIndex =
			currentLineIndex === 0
				? store.loop
					? lines.length - 1
					: currentLineIndex
				: currentLineIndex - 1

		const prevLine = lines[prevIndex]

		const col = cursorPosition - currLine.firstCharIndex
		const safeCol = Math.min(col, prevLine.length - 1)

		const target = prevLine.firstCharIndex + safeCol

		this.highlighter.highlight(target, target)
	}

	nextLine() {
		const { highlightIndexStart, highlightIndexEnd, highlightElement } =
			this.highlighter.getInfo()

		if (visibilityCheck(highlightElement, (is) => !is('partially-visible'))) {
			const letterElements = [...this.letterElements]
			const firstVisibleElement = getFirstVisibleElement(letterElements)
			const index = letterElements.indexOf(firstVisibleElement)
			this.highlighter.highlight(index)
			return
		}

		if (highlightIndexStart !== highlightIndexEnd) {
			// this.highlighter.highlight(highlightIndexEnd, highlightIndexEnd)
			// return
		}

		const cursorPosition = highlightIndexEnd

		const textInfo = this.getTextInfo(cursorPosition)
		const { lines, currentLineIndex } = textInfo

		const currLine = lines[currentLineIndex]

		const nextLineIndex =
			currentLineIndex === lines.length - 1
				? store.loop
					? 0
					: currentLineIndex
				: currentLineIndex + 1

		const nextLine = lines[nextLineIndex]

		const col = cursorPosition - currLine.firstCharIndex
		const safeCol = Math.min(col, nextLine.length - 1)

		const target = nextLine.firstCharIndex + safeCol

		this.highlighter.highlight(target)
	}

	moveSelectionStartToPreviousLine() {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()

		const textInfo = this.getTextInfo()

		const { lines, currentLineIndex } = textInfo

		const currLine = lines[currentLineIndex]

		const isAtLineStart = highlightIndexStart === currLine.firstCharIndex

		const targetLineIndex = isAtLineStart
			? Math.max(0, currentLineIndex - 1)
			: currentLineIndex

		const target = lines[targetLineIndex].firstCharIndex

		this.highlighter.highlight(target, highlightIndexEnd)
	}

	moveSelectionStartToNextLine() {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()

		const textInfo = this.getTextInfo()

		const { lines, currentLineIndex } = textInfo

		const currLine = lines[currentLineIndex]

		const isAtLineStart = highlightIndexStart === currLine.firstCharIndex

		const targetLineIndex = isAtLineStart
			? Math.min(lines.length - 1, currentLineIndex + 1)
			: currentLineIndex

		const target = lines[targetLineIndex].firstCharIndex

		if (target > highlightIndexEnd) {
			return
		}

		this.highlighter.highlight(target, highlightIndexEnd)
	}

	moveSelectionEndToPreviousLine() {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()

		const textInfo = this.getTextInfo(highlightIndexEnd)

		const { lines, currentLineIndex } = textInfo

		const currLine = lines[currentLineIndex]

		const lineEnd = currLine.firstCharIndex + currLine.length - 1

		const isAtLineEnd = highlightIndexEnd === lineEnd

		const targetLineIndex = isAtLineEnd
			? Math.max(0, currentLineIndex - 1)
			: currentLineIndex

		const targetLine = lines[targetLineIndex]
		const target = targetLine.firstCharIndex + targetLine.length

		if (target < highlightIndexStart) {
			return
		}

		this.highlighter.highlight(highlightIndexStart, target - 1)
	}

	moveSelectionEndToNextLine() {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()

		const textInfo = this.getTextInfo(highlightIndexEnd)

		const { lines, currentLineIndex } = textInfo

		const currLine = lines[currentLineIndex]

		const isAtLineEnd =
			highlightIndexEnd === currLine.firstCharIndex + currLine.length - 1

		let targetLineIndex = currentLineIndex

		if (isAtLineEnd) {
			targetLineIndex = Math.min(lines.length - 1, currentLineIndex + 1)
		}

		const targetLine = lines[targetLineIndex]
		const target = targetLine.firstCharIndex + targetLine.length

		this.highlighter.highlight(highlightIndexStart, target - 1)
	}

	increaseLeftWordSelection(jumpCharacters = [' ']): void {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()
		const letters = stateless.cleanLetters

		let start = highlightIndexStart - 1

		if (start < 0) return

		// Skip excluded characters.
		while (start >= 0 && jumpCharacters.includes(letters[start])) {
			start--
		}

		if (start < 0) return

		const currentType = getCharType(letters[start])

		// Move left through the current type run.
		while (start - 1 >= 0 && getCharType(letters[start - 1]) === currentType) {
			start--
		}

		this.highlighter.highlight(start, highlightIndexEnd)
	}

	decreaseLeftWordSelection(jumpCharacters = [' ']): void {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()
		const letters = stateless.cleanLetters

		let start = highlightIndexStart

		if (start >= highlightIndexEnd) return

		const currentType = getCharType(letters[start])

		// Move right to the end of the current type run.
		while (
			start + 1 <= highlightIndexEnd &&
			getCharType(letters[start + 1]) === currentType
		) {
			start++
		}

		// Remove the current type run.
		start++

		// Skip excluded characters after the removed run.
		while (
			start < highlightIndexEnd &&
			jumpCharacters.includes(letters[start])
		) {
			start++
		}

		this.highlighter.highlight(start, highlightIndexEnd)
	}

	increaseRightWordSelection(jumpCharacters = [' ']): void {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()
		const letters = stateless.cleanLetters

		let end = highlightIndexEnd + 1

		if (end >= letters.length) return

		// Skip excluded characters before entering the next run.
		while (end < letters.length && jumpCharacters.includes(letters[end])) {
			end++
		}

		if (end >= letters.length) return

		const currentType = getCharType(letters[end])

		// Move right through the current type run.
		while (
			end + 1 < letters.length &&
			getCharType(letters[end + 1]) === currentType
		) {
			end++
		}

		this.highlighter.highlight(highlightIndexStart, end)
	}

	decreaseRightWordSelection(jumpCharacters = [' ']): void {
		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()
		const letters = stateless.cleanLetters

		let end = highlightIndexEnd

		if (end <= highlightIndexStart) return

		const currentType = getCharType(letters[end])

		// Move left to the beginning of the current type run.
		while (
			end - 1 >= highlightIndexStart &&
			getCharType(letters[end - 1]) === currentType
		) {
			end--
		}

		// Remove the current type run.
		end--

		// Skip excluded characters after the removed run.
		while (end > highlightIndexStart && jumpCharacters.includes(letters[end])) {
			end--
		}

		if (end < highlightIndexStart) {
			this.highlighter.highlight(highlightIndexStart, highlightIndexStart)
			return
		}

		this.highlighter.highlight(highlightIndexStart, end)
	}

	addCurrentSelectionToJpSynDex() {
		const { content } = this.highlighter.getInfo()
		if (content) {
			document.dispatchEvent(
				new CustomEvent('add-jpsyndex-item', {
					bubbles: true,
					detail: {
						word: content,
					},
				}),
			)
		}
	}

	copySelectionToClipBoard() {
		const { content } = this.highlighter.getInfo()
		if (content) {
			copyToClipboard(content, content)
		}
	}

	getContent() {
		const { content } = this.highlighter.getInfo()
		if (content) {
			return content
		}
	}

	openChatGPTSelector() {
		const { content } = this.highlighter.getInfo()
		if (content) {
			if (store.mostHighlightedOpenInSameTab && this.isMostHighlighted()) {
				window.location.href = chatGptMediatorUrl(content)
			} else {
				chatGptMediatorOpen(content)
			}
		}
	}

	async openCNRTLOrJisho() {
		const { content } = this.highlighter.getInfo()
		if (content) {
			let url: string
			if (hasSomeJapanese(content)) {
				url = jishoUrl(content)
			} else {
				// url = `https://www.cnrtl.fr/definition/${encodeURIComponent(content)}`
				url = cnrtlUrl(content)
			}
			if (store.mostHighlightedOpenInSameTab && this.isMostHighlighted()) {
				window.location.href = url
			} else {
				window.open(url, '_blank')
			}
		}
	}

	async speakSelection() {
		const { content } = this.highlighter.getInfo()
		if (!content) return

		const text = content.trim()
		if (!text) return

		let lang: Language

		if (hasSomeJapanese(text)) {
			lang = 'ja'
		} else {
			// const {detect} = await import('tinyld')
			// lang = detect(text, {only: ['en', 'fr']})
			lang = store.lang
		}

		function guessWithKeywords(t: string) {
			const s = t.toLowerCase()

			// FR
			if (/[éèêàùç]/.test(s)) return 'fr'
			if (/\b(le|la|les|un|une|des|est|et)\b/.test(s)) return 'fr'

			// EN
			if (/\b(a|an|the|and|is|are|this|that)\b/.test(s)) return 'en'

			return null
		}

		if (!lang) {
			lang = guessWithKeywords(text)
		}

		// fallback final assumé
		if (!lang) lang = 'en'

		playTTS(text, lang)
		return

		// toast(lang, {timeoutMs: 1000})

		if (
			(lang === 'en' && store.enTTS === 'kokoro') ||
			(lang === 'ja' && store.jaTTS === 'kokoro') ||
			(lang === 'fr' && store.frTTS === 'kokoro')
		) {
			try {
				ttsPlayer.cancelAllSpeeches()
				const { playPromise } = ttsPlayer.play([text, lang], {
					volume: store.volume,
				})
				await playPromise
			} catch (err) {
				// toast(err.message)
			} finally {
				return
			}
		}

		switch (lang) {
			case 'ja':
				switch (store.jaTTS) {
					case 'gemini':
						playTTS(text, lang)
						break
					case 'voicevox':
						playTTS(text, lang)
						break
					case 'kokoro':
				}
				break

			case 'en':
				// if (store.enTTS === 'gemini') {
				// 	try {
				// 		// Couldn't play real japanese audio, fallback to tts if possible
				// 		const audio = tts({
				// 			text,
				// 			languageCode: 'en-US',
				// 			// model: TTS_MODELS.GEMINI_3_1_FLASH_TTS,
				// 			// @ts-ignore
				// 			model: 'gemini-3.8-flash-tts',
				// 			// model: TTS_MODELS.GEMINI_2_5_FLASH_TTS,
				// 			voice: 'random',
				// 		})
				// 		await audio.play()
				// 	} catch (err) {
				// 		console.log(err)
				// 		toast('No TTS found.')
				// 	}
				// }

				break
			case 'fr':
			default:
				speakEnglish(text)
		}
	}

	search(
		word: string,
		{ fromCursor = true }: { fromCursor?: boolean } = {},
	): void {
		const occurrences = findOccurrences(stateless.cleanLetters, word)

		if (!occurrences.length) {
			toast(`"${word}" not found`)
			return
		}

		const { highlightIndexStart, highlightIndexEnd } =
			this.highlighter.getInfo()

		const currentIndex = occurrences.findIndex(
			({ start, end }) =>
				start === highlightIndexStart && end === highlightIndexEnd,
		)

		if (currentIndex !== -1) {
			if (occurrences.length === 1) {
				toast(`No other occurrence of "${word}"`)
				return
			}

			const next = occurrences[(currentIndex + 1) % occurrences.length]!
			this.highlighter.highlight(next.start, next.end)
			return
		}

		let nextIndex = 0

		if (fromCursor) {
			const cursor =
				highlightIndexStart === highlightIndexEnd
					? highlightIndexStart
					: highlightIndexEnd + 1

			const containingIndex = occurrences.findIndex(
				({ start, end }) => cursor >= start && cursor <= end,
			)

			if (containingIndex !== -1) {
				nextIndex = containingIndex
			} else {
				const afterCursorIndex = occurrences.findIndex(
					({ start }) => start >= cursor,
				)

				nextIndex = afterCursorIndex === -1 ? 0 : afterCursorIndex
			}
		}

		const next = occurrences[nextIndex]!
		this.highlighter.highlight(next.start, next.end)
	}

	async toastHiragana() {
		const { content } = this.highlighter.getInfo()
		if (content) {
			toast({ message: await kuromoji.toHiragana(content) })
		}
	}
}

// export let mainPage = new PageMain()
// mainPage.active = true
