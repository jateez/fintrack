import { describe, expect, test } from 'bun:test'
import { parseAmount, parseDate } from './fields.ts'
import { parseMessage } from './index.ts'

const BCA_POCKET = `
Hi BUDI SANTOSO,
You just made a transaction through myBCA.
Here are the details of your transaction :

Status    :    Top Up Pocket Successful
Transaction Date    :    25 Dec 2026 08:45:48
Beneficiary Pocket    :    General Savings
Beneficiary Pocket Account No.    :    00000000000000000
Source of Fund    :    1234****56
Amount    :    IDR 3,400,000.00
Transaction Type    :    Pocket Transaction
Reference No.    :    0000120261225084548476TPK0000000001
Please save this email as your transaction reference.
If you do not recognize this transaction, immediately contact Halo BCA at 1500888.
Best Regards,

PT Bank Central Asia Tbk`

const BRI_BRIVA = `
Halo BUDI SANTOSO,

Berikut detail transaksi kamu di BRImo:

Total Transaksi
Rp242.250
Tujuan
$img_name
bXXXXXXXX1

SHOPEE

112000000000001

Nomor Referensi    100000000001
Tanggal Transaksi    25 Desember 2026, 10:13 WIB
Rekening Sumber Dana    1234 **** **** 567
Nama Sumber Dana    BUDI SANTOSO
Jenis Transaksi    Pembayaran BRIVA
Keterangan    BXXXXXXXXXXXo
Catatan    -
Nominal    Rp242.000
Biaya Admin    Rp250
INFORMASI:

Biaya Termasuk PPN (Apabila Dikenakan/Apabila Ada)
PT. Bank Rakyat Indonesia (Persero) Tbk.`

const BRI_QRIS = `
Halo BUDI SANTOSO,

Berikut detail transaksi kamu di BRImo:

Total Transaksi
5.000
Tujuan
Product.png
WARUNG CONTOH

QRIS Bayar

9360000000000000001

Nomor Referensi    100000000002
Tanggal Transaksi    24 Dec 2026, 21:18:51 WIB
Rekening Sumber Dana    1234 **** **** 5678
Nama Sumber Dana    BUDI SANTOSO
Jenis Transaksi    QRIS Bayar
Nama Merchant    WARUNG CONTOH
Lokasi Merchant    JAKARTA TIMUR
Nama Penerbit    BRI
Nama Pengakuisisi    BRI
Kode PAN Pelanggan    9360000000000000001
Merchant PAN    936000000000000002
ID Terminal    A01
Catatan    -
Nominal    Rp5.000
Biaya Admin    Rp0
INFORMASI:

PT. Bank Rakyat Indonesia (Persero) Tbk.`

describe('bank emails', () => {
  test('BCA pocket top-up is a transfer, not spending', () => {
    expect(parseMessage(BCA_POCKET)).toEqual({
      outcome: 'parsed',
      transaction: {
        provider: 'bca',
        kind: 'transfer',
        amount: 3_400_000,
        fee: 0,
        occurredAt: '2026-12-25T08:45:48+07:00',
        description: 'General Savings',
        reference: '0000120261225084548476TPK0000000001',
        review: null,
      },
    })
  })

  test('BRI payment to a wallet keeps the fee and asks what it was', () => {
    expect(parseMessage(BRI_BRIVA)).toEqual({
      outcome: 'parsed',
      transaction: {
        provider: 'bri',
        kind: 'expense',
        amount: 242_000,
        fee: 250,
        occurredAt: '2026-12-25T10:13:00+07:00',
        description: 'SHOPEE',
        reference: '100000000001',
        review: 'Was this a purchase or a SHOPEE top-up?',
      },
    })
  })

  test('BRI QRIS payment is confirmed spending at the merchant', () => {
    expect(parseMessage(BRI_QRIS)).toEqual({
      outcome: 'parsed',
      transaction: {
        provider: 'bri',
        kind: 'expense',
        amount: 5_000,
        fee: 0,
        occurredAt: '2026-12-24T21:18:51+07:00',
        description: 'WARUNG CONTOH',
        reference: '100000000002',
        review: null,
      },
    })
  })

  test.each([BCA_POCKET, BRI_BRIVA, BRI_QRIS])('layout and bold markers do not matter', (email) => {
    const onePerLine = email.replace(/ {2,}/g, '\n')
    const bold = email.replace(/^(\S.*?) {2,}(.+)$/gm, '*$1* *$2*')
    expect(parseMessage(onePerLine)).toEqual(parseMessage(email))
    expect(parseMessage(bold)).toEqual(parseMessage(email))
  })

  test('unknown BCA transaction types need review', () => {
    const result = parseMessage(BCA_POCKET.replace('Pocket Transaction', 'Something New'))
    expect(result).toMatchObject({ transaction: { kind: 'expense', review: expect.any(String) } })
  })
})

describe('messages without a certain transaction', () => {
  test('a total that does not add up is left for a person', () => {
    expect(parseMessage(BRI_BRIVA.replace('Rp242.250', 'Rp999.999'))).toEqual({
      outcome: 'unparsed',
    })
  })

  test('an unfamiliar payment message is left for a person', () => {
    expect(parseMessage('Pembayaran Rp25.000 ke Kopi Contoh berhasil')).toEqual({
      outcome: 'unparsed',
    })
  })

  test('Indonesian QRIS and pembelian messages with OTP warning footers are kept for review', () => {
    expect(
      parseMessage(
        'QRIS ke Warung Kopi Rp15.000 berhasil. Jangan pernah bagikan kode OTP kepada siapapun. Hubungi Halo BCA 1500888.',
      ),
    ).toEqual({ outcome: 'unparsed' })
    expect(parseMessage('Pembelian Rp42.000 di Toko Contoh berhasil')).toEqual({
      outcome: 'unparsed',
    })
  })

  test.each([
    'Kode OTP kamu 123456 untuk transaksi Rp50.000',
    'Selamat Natal dari kami',
    BCA_POCKET.replace('Successful', 'Failed'),
    BCA_POCKET.replace('Successful', 'Unsuccessful'),
    'Pembayaran Rp50.000 ke Warung Contoh gagal',
  ])('one-time codes, greetings and failed payments are ignored', (body) => {
    expect(parseMessage(body)).toEqual({ outcome: 'ignored' })
  })
})

test.each([
  ['5.000', 5_000],
  ['Rp242.250', 242_250],
  ['Rp50.000,00', 50_000],
  ['IDR 3,400,000.00', 3_400_000],
  ['IDR 50,000.5', 50_000.5],
  ['Rp0', 0],
  ['Rp1.500,75', 1_500.75],
  ['-', null],
])('parseAmount(%s)', (value, expected) => {
  expect(parseAmount(value)).toBe(expected)
})

test.each([
  ['1 Agustus 2026, 07:05 WIB', '2026-08-01T07:05:00+07:00'],
  ['31 Mei 2026 23:59:59 WITA', '2026-05-31T23:59:59+08:00'],
  ['31 Foo 2026 23:59', null],
  ['31 Feb 2026 12:00 WIB', null],
  ['1 Agustus 2026, 25:99 WIB', null],
])('parseDate(%s)', (value, expected) => {
  expect(parseDate(value)).toBe(expected)
})
