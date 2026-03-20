# CARA PAKAI AUTO MINT
1. "npm install"
2. isi .env seperti ini
```env
PRIVATE_KEY=0xYOUR_PRIVATE_KEY
TEMPO_RPC_URL=RPC URL ALCHEMY
MINT_ENDPOINT=https://pr0t0c0in.up.railway.app/api/mint
QUOTED_PRICE=0.1
SUBMIT_RETRY_MS=75
```
3. trus jalanin "npm run mint"

# CARA PAKAI SUBMIT TX (Khusus TX cangkang)
1. ikuti step 1 dan 2 diatas
2. bikin file tx.txt di root directory protocoin
3. isi tx.txt dengan TX hash mu, 1 txhash 1 baris, contoh
```env
0x9d33fb045357....
0x8f64fbfb3991....
0x48ec73a94844....
0x7ab0c8eed114....
```
4. run command "npm run submit-batch -- tx.txt"

DYOR YA, SCRIPT BELUM SEMPURNA.
