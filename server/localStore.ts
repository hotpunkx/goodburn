import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { formatUnits, parseUnits } from 'viem'

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data')
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads')
const DB_PATH = path.join(DATA_DIR, 'db.json')

export type FulfillmentStatus =
  | 'awaiting_donor'
  | 'donor_paid_pending_manual'
  | 'verified'
  | 'rejected'

export type VerificationStatus = 'pending_review' | 'verified' | 'rejected'

export interface StoredRequest {
  id: string
  chainId: number
  onchainBillId: string | null
  onchainContractAddress?: string | null
  txHash: string | null
  requesterAddress: string
  payoutAddress: string
  payoutMode: 'direct' | 'external'
  externalUrl: string | null
  trackingTokenHash?: string
  title: string
  pitch: string
  category: string
  amountUsdc: string
  fundedUsdc: string
  deadline: number
  imageKey: string | null
  imageUrl: string | null
  applicantType: string
  organization: string | null
  contactEmail: string | null
  fundsUse: string | null
  urgent: boolean
  status: string
  fulfillmentStatus: FulfillmentStatus
  verificationStatus: VerificationStatus
  paidBy: string | null
  donorTxHash: string | null
  paidAt: number | null
  fulfillmentProof: string | null
  adminNote: string | null
  verifiedBy: string | null
  verifiedAt: number | null
  payoutPreference?: 'any' | 'chosen'
  preferredPayoutToken?: string | null
  preferredPayoutSymbol?: string | null
  createdAt: number
  updatedAt: number
}

export interface StoredProfile {
  address: string
  moniker: string
  bio: string
  avatarUrl: string
  socialHandle: string
  updatedAt: number
}

interface LocalDbSchema {
  requests: StoredRequest[]
  profiles: Record<string, StoredProfile>
  bookmarks: Record<string, string[]>
  media: Record<string, { contentType: string; sizeBytes: number; uploaderAddress: string; createdAt: number }>
}

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true })
}

function readDb(): LocalDbSchema {
  ensureDirs()
  if (!fs.existsSync(DB_PATH)) {
    return { requests: [], profiles: {}, bookmarks: {}, media: {} }
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8')
  if (!raw.trim()) {
    return { requests: [], profiles: {}, bookmarks: {}, media: {} }
  }
  return JSON.parse(raw) as LocalDbSchema
}

function writeDb(db: LocalDbSchema) {
  ensureDirs()
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8')
  fs.renameSync(tmpPath, DB_PATH)
}

export function saveMediaFile(buffer: Buffer, contentType: string, uploaderAddress: string) {
  ensureDirs()
  const ext = contentType.split('/')[1]?.replace('jpeg', 'jpg') || 'webp'
  const key = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`
  fs.writeFileSync(path.join(UPLOADS_DIR, key), buffer)

  const db = readDb()
  db.media[key] = {
    contentType,
    sizeBytes: buffer.byteLength,
    uploaderAddress: uploaderAddress.toLowerCase(),
    createdAt: Date.now(),
  }
  writeDb(db)

  return { key, url: `/api/media/${key}`, sizeBytes: buffer.byteLength, contentType }
}

export function getMediaFile(key: string): { filePath: string; contentType: string } | null {
  if (!key || key.includes('..') || key.includes('/') || key.includes('\\')) return null
  const filePath = path.join(UPLOADS_DIR, key)
  if (!fs.existsSync(filePath)) return null
  const db = readDb()
  const meta = db.media[key]
  return { filePath, contentType: meta?.contentType || 'image/webp' }
}

export function createRequestRecord(
  input: Omit<
    StoredRequest,
    | 'id'
    | 'status'
    | 'fundedUsdc'
    | 'fulfillmentStatus'
    | 'verificationStatus'
    | 'paidBy'
    | 'donorTxHash'
    | 'paidAt'
    | 'fulfillmentProof'
    | 'adminNote'
    | 'verifiedBy'
    | 'verifiedAt'
    | 'createdAt'
    | 'updatedAt'
  >,
): StoredRequest {
  const db = readDb()
  const now = Date.now()
  const rec: StoredRequest = {
    ...input,
    id: crypto.randomUUID(),
    fundedUsdc: '0',
    status: 'Open',
    fulfillmentStatus: 'awaiting_donor',
    verificationStatus: 'pending_review',
    paidBy: null,
    donorTxHash: null,
    paidAt: null,
    fulfillmentProof: null,
    adminNote: null,
    verifiedBy: null,
    verifiedAt: null,
    createdAt: now,
    updatedAt: now,
  }
  db.requests.unshift(rec)
  writeDb(db)
  return rec
}

export function findRequestRecord(idOrBillId: string): StoredRequest | null {
  const db = readDb()
  return db.requests.find(r => r.id === idOrBillId || r.onchainBillId === idOrBillId) ?? null
}

export function hasDonorTxHash(txHash: string, excludeId?: string): boolean {
  const db = readDb()
  const norm = txHash.toLowerCase()
  return db.requests.some(r => r.donorTxHash?.toLowerCase() === norm && r.id !== excludeId)
}

export function linkOnchainBillRecord(
  id: string,
  onchainBillId: string,
  txHash?: string,
): StoredRequest | null {
  const db = readDb()
  const rec = db.requests.find(r => r.id === id)
  if (!rec) return null
  rec.onchainBillId = onchainBillId
  if (txHash) rec.txHash = txHash
  rec.updatedAt = Date.now()
  writeDb(db)
  return rec
}

export function recordDonorPayment(
  id: string,
  opts: { paidBy: string; fundedUsdc?: string; txHash: string; fullPay: boolean },
): StoredRequest | null {
  const db = readDb()
  const rec = db.requests.find(r => r.id === id)
  if (!rec) return null
  if (rec.donorTxHash?.toLowerCase() === opts.txHash.toLowerCase()) return rec

  const prevFunded = parseUnits(rec.fundedUsdc || '0', 6)
  const totalAmount = parseUnits(rec.amountUsdc, 6)
  const nextFunded = opts.fullPay ? totalAmount : parseUnits(opts.fundedUsdc || '0', 6)
  if (nextFunded <= prevFunded || nextFunded > totalAmount) return null

  const now = Date.now()
  const isFull = nextFunded === totalAmount
  rec.fundedUsdc = formatUnits(nextFunded, 6)
  rec.paidBy = opts.paidBy.toLowerCase()
  rec.donorTxHash = opts.txHash.toLowerCase()
  rec.paidAt = Math.floor(now / 1000)

  if (isFull) {
    if (rec.payoutMode === 'external') {
      rec.fulfillmentStatus = 'donor_paid_pending_manual'
      rec.status = 'Paid'
    } else {
      rec.fulfillmentStatus = 'verified'
      rec.verificationStatus = 'verified'
      rec.status = 'Paid'
      rec.verifiedAt = now
      rec.verifiedBy = 'onchain'
    }
  }
  rec.updatedAt = now
  writeDb(db)
  return rec
}

export function adminUpdateRequestRecord(
  id: string,
  opts: {
    action: 'verify' | 'mark_manual_paid' | 'reject'
    fulfillmentProof?: string
    adminNote?: string
    verifiedBy?: string
  },
): StoredRequest | null {
  const db = readDb()
  const rec = db.requests.find(r => r.id === id)
  if (!rec) return null

  const now = Date.now()
  if (opts.fulfillmentProof !== undefined) rec.fulfillmentProof = opts.fulfillmentProof.trim() || null
  if (opts.adminNote !== undefined) rec.adminNote = opts.adminNote.trim() || null
  rec.verifiedBy = (opts.verifiedBy || 'admin').toLowerCase()
  rec.verifiedAt = now

  if (opts.action === 'reject') {
    rec.verificationStatus = 'rejected'
    rec.fulfillmentStatus = 'rejected'
    rec.status = 'Cancelled'
  } else if (opts.action === 'mark_manual_paid') {
    rec.verificationStatus = 'verified'
    rec.fulfillmentStatus = 'verified'
    rec.status = 'Paid'
    if (!rec.paidAt) rec.paidAt = Math.floor(now / 1000)
  } else {
    // 'verify': verify an open request (or mark paid if donor already paid)
    rec.verificationStatus = 'verified'
    if (rec.fulfillmentStatus === 'donor_paid_pending_manual') {
      rec.fulfillmentStatus = 'verified'
      rec.status = 'Paid'
    }
  }

  rec.updatedAt = now
  writeDb(db)
  return rec
}

export function toPublicRequest(record: StoredRequest) {
  const { contactEmail, adminNote, verifiedBy, verifiedAt, externalUrl, fulfillmentProof, trackingTokenHash, ...publicFields } = record
  return publicFields
}

export function listPublicRequests(chainId: number, category?: string, limit = 50, offset = 0) {
  const db = readDb()
  const filtered = db.requests.filter(r => {
    if (r.chainId !== chainId) return false
    if (r.verificationStatus !== 'verified') return false
    if (category && category !== 'All' && r.category !== category) return false
    return true
  })
  return filtered.slice(offset, offset + limit).map(toPublicRequest)
}

export function listAdminRequests(chainId?: number) {
  const db = readDb()
  return chainId ? db.requests.filter(r => r.chainId === chainId) : db.requests
}

export function getProfileRecord(address: string): StoredProfile {
  const db = readDb()
  const norm = address.toLowerCase()
  return db.profiles[norm] ?? {
    address: norm,
    moniker: '',
    bio: 'Private Philanthropist on Arc Network',
    avatarUrl: '',
    socialHandle: '',
    updatedAt: 0,
  }
}

export function upsertProfileRecord(input: StoredProfile): StoredProfile | null {
  const db = readDb()
  const norm = input.address.toLowerCase()
  if ((db.profiles[norm]?.updatedAt ?? 0) >= input.updatedAt) return null
  const rec: StoredProfile = { ...input, address: norm }
  db.profiles[norm] = rec
  writeDb(db)
  return rec
}

export function getBookmarksRecord(address: string): string[] {
  const db = readDb()
  return db.bookmarks[address.toLowerCase()] ?? []
}

export function toggleBookmarkRecord(address: string, billId: string): boolean {
  const db = readDb()
  const norm = address.toLowerCase()
  const current = new Set(db.bookmarks[norm] ?? [])
  let bookmarked: boolean
  if (current.has(billId)) {
    current.delete(billId)
    bookmarked = false
  } else {
    current.add(billId)
    bookmarked = true
  }
  db.bookmarks[norm] = Array.from(current)
  writeDb(db)
  return bookmarked
}
