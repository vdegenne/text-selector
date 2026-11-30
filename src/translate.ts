const TRANSLATE_API_URL =
	'https://script.google.com/macros/s/AKfycbygynQ_0F018pSlvWglmtnGKfbWRoPGmFCO-9ydu01-IkJPwPHUIVNkyduR0jGTYY94/exec'

const DB_NAME = 'translation-cache'
const DB_VERSION = 1
const STORE_NAME = 'translations'

const cache = new Map<string, Promise<string>>()

let databasePromise: Promise<IDBDatabase> | undefined

interface TranslationRecord {
	key: string
	translation: string
}

function normalizeText(text: string): string {
	return text
		.normalize('NFC')
		.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '')
		.replace(/[ \t]+/g, ' ')
}

function getTranslationKey(
	text: string,
	source: string,
	target: string,
): string {
	return JSON.stringify([text, source, target])
}

function openDatabase(): Promise<IDBDatabase> {
	if (databasePromise) {
		return databasePromise
	}

	if (typeof indexedDB === 'undefined') {
		return Promise.reject(new Error('IndexedDB is unavailable'))
	}

	// toast('Opening translation database...')
	console.log('Opening translation database...')

	databasePromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION)

		request.onupgradeneeded = () => {
			const db = request.result

			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME, {
					keyPath: 'key',
				})

				// toast('Translation database initialized')
				console.log('Translation database initialized')
			}
		}

		request.onsuccess = () => {
			// toast('Translation database ready')
			console.log('Translation database ready')
			resolve(request.result)
		}

		request.onerror = () => {
			reject(request.error ?? new Error('Database opening failed'))
		}

		request.onblocked = () => {
			// toast('Translation database opening blocked')
			console.log('Translation database opening blocked')
		}
	})

	databasePromise.catch(() => {
		databasePromise = undefined
	})

	return databasePromise
}

async function readTranslation(key: string): Promise<string | undefined> {
	const db = await openDatabase()

	return new Promise((resolve, reject) => {
		const transaction = db.transaction(STORE_NAME, 'readonly')
		const request = transaction.objectStore(STORE_NAME).get(key)

		request.onsuccess = () => {
			const record = request.result as TranslationRecord | undefined

			resolve(
				typeof record?.translation === 'string'
					? record.translation
					: undefined,
			)
		}

		request.onerror = () => {
			reject(request.error ?? new Error('Database read failed'))
		}
	})
}

async function writeTranslation(
	key: string,
	translation: string,
): Promise<void> {
	const db = await openDatabase()

	return new Promise((resolve, reject) => {
		const transaction = db.transaction(STORE_NAME, 'readwrite')

		transaction.objectStore(STORE_NAME).put({
			key,
			translation,
		} satisfies TranslationRecord)

		transaction.oncomplete = () => resolve()

		transaction.onerror = () => {
			reject(transaction.error ?? new Error('Database write failed'))
		}

		transaction.onabort = () => {
			reject(transaction.error ?? new Error('Database write aborted'))
		}
	})
}

export function translate(
	text: string,
	source = '',
	target = 'en',
): Promise<string> {
	text = normalizeText(text)
	source = source.trim()
	target = target.trim()

	const key = getTranslationKey(text, source, target)

	const cached = cache.get(key)

	if (cached) {
		// toast('Translation: runtime cache HIT')
		console.log('Translation: runtime cache HIT')
		return cached
	}

	// toast('Translation: runtime cache MISS')
	console.log('Translation: runtime cache MISS')

	const promise = fetchCachedTranslation(key, text, source, target).catch(
		(error: unknown) => {
			cache.delete(key)
			throw error
		},
	)

	cache.set(key, promise)

	return promise
}

async function fetchCachedTranslation(
	key: string,
	text: string,
	source: string,
	target: string,
): Promise<string> {
	// First, try the persistent cache.

	try {
		const translation = await readTranslation(key)

		if (translation !== undefined) {
			// toast('Translation: IndexedDB HIT')
			console.log('Translation: IndexedDB HIT')
			return translation
		}

		// toast('Translation: IndexedDB MISS')
		console.log('Translation: IndexedDB MISS')
	} catch (error) {
		// toast(
		// 	`Translation: IndexedDB read failed, falling back to API (${String(error)})`,
		// )
		console.log(
			`Translation: IndexedDB read failed, falling back to API (${String(error)})`,
		)
	}

	// No cached translation: request it from the remote API.

	const translation = await fetchTranslation(text, source, target)

	// Persist the result, but never let a database error
	// prevent an otherwise successful translation.

	try {
		await writeTranslation(key, translation)
		// toast('Translation: saved to IndexedDB')
		console.log('Translation: saved to IndexedDB')
	} catch (error) {
		// toast(`Translation: IndexedDB write failed (${String(error)})`)
		console.log(`Translation: IndexedDB write failed (${String(error)})`)
	}

	return translation
}

async function fetchTranslation(
	text: string,
	source: string,
	target: string,
): Promise<string> {
	const params = new URLSearchParams({
		text,
		source,
		target,
	})

	// toast('Translation: requesting remote API...')
	console.log('Translation: requesting remote API...')

	const response = await fetch(`${TRANSLATE_API_URL}?${params}`)

	if (!response.ok) {
		throw new Error(
			`Translation request failed: ${response.status} ${response.statusText}`,
		)
	}

	const result = (await response.json()) as {
		translation?: string
		error?: string
	}

	if (result.error) {
		throw new Error(result.error)
	}

	if (typeof result.translation !== 'string') {
		throw new Error('Invalid translation response')
	}

	// toast('Translation: remote API success')
	console.log('Translation: remote API success')

	return result.translation
}
