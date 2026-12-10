import {readFileSync,writeFileSync} from 'node:fs';
import {privateDecrypt} from 'node:crypto';
import {RSA_PKCS1_OAEP_PADDING} from 'node:constants';

const root='/srv/projects/Sexshop';
const envelope=JSON.parse(readFileSync(process.argv[2],'utf8'));
if(envelope.v!==1||!/^[A-Za-z0-9+/=]+$/.test(envelope.ciphertext))throw Error('invalid_envelope');
const decrypted=privateDecrypt({key:readFileSync(root+'/.private/vivelavita-transfer.pem'),oaepHash:'sha256',padding:RSA_PKCS1_OAEP_PADDING},Buffer.from(envelope.ciphertext,'base64'));
const url=new URL(decrypted.toString('utf8'));
if(url.protocol!=='https:'||url.hostname!=='www.vivelavita.com'||url.pathname!=='/modulos/afiliados/feed.php'||!url.searchParams.get('k')||url.searchParams.get('idioma')!=='pt'||url.searchParams.get('top')!=='2000')throw Error('invalid_feed_endpoint');
writeFileSync(root+'/.private/vivelavita-feed-url',url.href+'\n',{mode:0o600});
console.log('PRIVATE_VIVELAVITA_FEED_CONFIG=INSTALLED');
