import { toast } from './snackbar.js'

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
	createdAt: number
	lastUsedAt: number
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

	console.log('Opening translation database...')

	databasePromise = new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION)

		request.onupgradeneeded = () => {
			const db = request.result

			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME, {
					keyPath: 'key',
				})

				console.log('Translation database initialized')
			}
		}

		request.onsuccess = () => {
			console.log('Translation database ready')
			resolve(request.result)
		}

		request.onerror = () => {
			reject(request.error ?? new Error('Database opening failed'))
		}

		request.onblocked = () => {
			console.log('Translation database opening blocked')
		}
	})

	databasePromise.catch(() => {
		databasePromise = undefined
	})

	return databasePromise
}

async function readTranslation(
	key: string,
): Promise<TranslationRecord | undefined> {
	const db = await openDatabase()

	return new Promise((resolve, reject) => {
		const transaction = db.transaction(STORE_NAME, 'readonly')
		const request = transaction.objectStore(STORE_NAME).get(key)

		request.onsuccess = () => {
			const record = request.result as TranslationRecord | undefined

			resolve(record)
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
	const now = Date.now()

	return new Promise((resolve, reject) => {
		const transaction = db.transaction(STORE_NAME, 'readwrite')

		transaction.objectStore(STORE_NAME).put({
			key,
			translation,
			createdAt: now,
			lastUsedAt: now,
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

async function touchTranslation(key: string): Promise<void> {
	const db = await openDatabase()

	return new Promise((resolve, reject) => {
		const transaction = db.transaction(STORE_NAME, 'readwrite')
		const store = transaction.objectStore(STORE_NAME)
		const request = store.get(key)

		request.onsuccess = () => {
			const record = request.result as TranslationRecord | undefined

			if (!record) {
				return
			}

			const now = Date.now()

			store.put({
				...record,
				createdAt: record.createdAt ?? now,
				lastUsedAt: now,
			})
		}

		request.onerror = () => {
			reject(request.error ?? new Error('Database read failed'))
		}

		transaction.oncomplete = () => resolve()

		transaction.onerror = () => {
			reject(transaction.error ?? new Error('Database update failed'))
		}

		transaction.onabort = () => {
			reject(transaction.error ?? new Error('Database update aborted'))
		}
	})
}

export function translate(
	text: string,
	source = '',
	target = 'en',
): Promise<string> {
	toast('Translating... Please wait')
	text = normalizeText(text)
	source = source.trim()
	target = target.trim()

	const key = getTranslationKey(text, source, target)

	const cached = cache.get(key)

	if (cached) {
		console.log('Translation: runtime cache HIT')

		// Update lastUsedAt after the pending translation
		// has completed, ensuring the record already exists.

		void cached
			.then(
				() => touchTranslation(key),
				() => undefined,
			)
			.catch((error: unknown) => {
				console.log(`Translation: lastUsedAt update failed (${String(error)})`)
			})

		return cached
	}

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
		const record = await readTranslation(key)

		if (typeof record?.translation === 'string') {
			console.log('Translation: IndexedDB HIT')

			// Update usage date, including migration of older records
			// that don't have date fields yet.

			try {
				await touchTranslation(key)
			} catch (error) {
				console.log(`Translation: lastUsedAt update failed (${String(error)})`)
			}

			return record.translation
		}

		console.log('Translation: IndexedDB MISS')
	} catch (error) {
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
		console.log('Translation: saved to IndexedDB')
	} catch (error) {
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

	console.log('Translation: remote API success')

	return result.translation
}
