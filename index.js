const fs = require('fs');
const path = require('path');
const {Readable} = require('stream');
const StorageBase = require('ghost-storage-base');
const {
    DeleteObjectCommand,
    GetObjectCommand,
    HeadObjectCommand,
    PutObjectCommand,
    S3Client
} = require('@aws-sdk/client-s3');

function stripTrailingSlashes(value = '') {
    return value.replace(/\/+$/, '');
}

function normalizeEndpoint(endpoint = '') {
    if (!endpoint) {
        return endpoint;
    }

    const endpointWithoutTrailingSlash = stripTrailingSlashes(endpoint);

    if (/^https?:\/\//i.test(endpointWithoutTrailingSlash)) {
        return endpointWithoutTrailingSlash;
    }

    return `https://${endpointWithoutTrailingSlash}`;
}

function toObjectKey(value = '') {
    if (!value) {
        return '';
    }

    try {
        const url = value.startsWith('//') ? new URL(`https:${value}`) : new URL(value);
        return url.pathname.replace(/^\/+/, '');
    } catch {
        return value.replace(/^\/+/, '');
    }
}

function toNodeReadableStream(body) {
    if (!body) {
        return null;
    }

    if (typeof body.pipe === 'function') {
        return body;
    }

    if (typeof body.transformToWebStream === 'function') {
        return Readable.fromWeb(body.transformToWebStream());
    }

    return null;
}

async function bodyToBuffer(body) {
    if (!body) {
        return Buffer.alloc(0);
    }

    if (Buffer.isBuffer(body)) {
        return body;
    }

    if (body instanceof Uint8Array) {
        return Buffer.from(body);
    }

    if (typeof body === 'string') {
        return Buffer.from(body);
    }

    if (typeof body.transformToByteArray === 'function') {
        const bytes = await body.transformToByteArray();
        return Buffer.from(bytes);
    }

    const stream = toNodeReadableStream(body);
    if (!stream) {
        throw new Error('S3 response body is not readable');
    }

    const chunks = [];
    for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
}

class Storage extends StorageBase {
    constructor(config = {}) {
        super(config);
        const {
            bucket,
            endpoint,
            accessKeyId,
            secretAccessKey,
            publicDomain,
            region = 'auto'
        } = config;

        this.bucket = bucket;
        this.endpoint = normalizeEndpoint(endpoint);
        this.accessKeyId = accessKeyId;
        this.secretAccessKey = secretAccessKey;
        this.domain = stripTrailingSlashes(publicDomain || this.endpoint);

        this.s3 = new S3Client({
            endpoint: this.endpoint,
            region,
            credentials: {
                accessKeyId: this.accessKeyId,
                secretAccessKey: this.secretAccessKey
            }
        });
    }

    async exists(filename, targetDir = '') {
        const objectKey = targetDir ? path.posix.join(targetDir, filename) : filename;

        try {
            await this.s3.send(new HeadObjectCommand({
                Bucket: this.bucket,
                Key: toObjectKey(objectKey)
            }));
            return true;
        } catch {
            return false;
        }
    }

    async save(image) {
        const now = new Date();
        const fileKey = `content/uploads/${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()}/${image.name}`;
        const buffer = await fs.promises.readFile(image.path);

        await this.s3.send(new PutObjectCommand({
            Bucket: this.bucket,
            Key: fileKey,
            Body: buffer,
            ContentType: image.type,
            CacheControl: 'max-age=31536000'
        }));

        return `${this.domain}/${fileKey}`;
    }

    serve() {
        return async (req, res, next) => {
            try {
                const response = await this.s3.send(new GetObjectCommand({
                    Bucket: this.bucket,
                    Key: toObjectKey(req.path)
                }));
                const stream = toNodeReadableStream(response.Body);

                if (!stream) {
                    throw new Error('S3 response body is not streamable');
                }

                stream.on('error', next);
                stream.pipe(res);
            } catch (error) {
                if (error.name === 'NoSuchKey' || error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
                    return next();
                }

                next(error);
            }
        };
    }

    async delete(fileName) {
        try {
            await this.s3.send(new DeleteObjectCommand({
                Bucket: this.bucket,
                Key: toObjectKey(fileName)
            }));
            return true;
        } catch {
            return false;
        }
    }

    async read(options = {}) {
        const response = await this.s3.send(new GetObjectCommand({
            Bucket: options.bucket || this.bucket,
            Key: toObjectKey(options.path || options.key)
        }));

        return bodyToBuffer(response.Body);
    }
}

module.exports = Storage;