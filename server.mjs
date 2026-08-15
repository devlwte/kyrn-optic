import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import sharp from 'sharp';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure multer for fast in-memory image buffer processing
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB max file size
  }
});

// Helper to sanitize and escape XML/SVG strings for watermarks
function escapeXml(unsafe) {
  return String(unsafe).replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
    }
  });
}

const routes = [
  // Web Application Main UI
  {
    method: 'get',
    path: '/',
    handler: async (req, res) => {
      try {
        res.render('index', {
          title: 'KyrnOptic Studio',
          sharpVersion: sharp.versions?.sharp || '0.33.x',
          formats: ['webp', 'avif', 'jpeg', 'png', 'tiff', 'gif']
        });
      } catch (err) {
        res.status(500).send(`Error al renderizar KyrnOptic: ${err.message}`);
      }
    }
  },

  // Health check endpoint for Kyrnex runtime
  {
    method: 'get',
    path: '/api/health',
    handler: (req, res) => {
      res.json({
        status: 'UP',
        app: 'KyrnOptic Studio',
        version: '1.0.0',
        engine: 'Sharp',
        sharpVersion: sharp.versions?.sharp || 'active',
        vipsVersion: sharp.versions?.vips || 'active',
        timestamp: new Date().toISOString()
      });
    }
  },

  // Inspect Image Metadata (EXIF, Dimensions, Color Space, Size)
  {
    method: 'post',
    path: '/api/inspect',
    middleware: upload.single('image'),
    handler: async (req, res) => {
      try {
        let imageBuffer = null;

        if (req.file) {
          imageBuffer = req.file.buffer;
        } else if (req.body?.base64) {
          const base64Data = req.body.base64.replace(/^data:image\/\w+;base64,/, '');
          imageBuffer = Buffer.from(base64Data, 'base64');
        }

        if (!imageBuffer) {
          return res.status(400).json({ error: 'No se recibió ninguna imagen para inspeccionar.' });
        }

        const image = sharp(imageBuffer);
        const metadata = await image.metadata();

        const stats = await image.stats().catch(() => null);

        res.json({
          success: true,
          format: metadata.format,
          width: metadata.width,
          height: metadata.height,
          space: metadata.space,
          channels: metadata.channels,
          depth: metadata.depth,
          density: metadata.density,
          hasAlpha: metadata.hasAlpha,
          orientation: metadata.orientation || 1,
          sizeBytes: imageBuffer.length,
          sizeFormatted: `${(imageBuffer.length / 1024).toFixed(1)} KB`,
          isProgressive: metadata.isProgressive,
          hasProfile: !!metadata.icc,
          exif: metadata.exif ? 'Presente (Se puede depurar)' : 'No detectado',
          dominantColor: stats?.dominant ? `rgb(${stats.dominant.r}, ${stats.dominant.g}, ${stats.dominant.b})` : null
        });
      } catch (err) {
        res.status(500).json({ error: `Error al inspeccionar imagen: ${err.message}` });
      }
    }
  },

  // Main Image Transformation & Optimization Pipeline
  {
    method: 'post',
    path: '/api/transform',
    middleware: upload.single('image'),
    handler: async (req, res) => {
      try {
        let imageBuffer = null;

        if (req.file) {
          imageBuffer = req.file.buffer;
        } else if (req.body?.base64) {
          const base64Data = req.body.base64.replace(/^data:image\/\w+;base64,/, '');
          imageBuffer = Buffer.from(base64Data, 'base64');
        }

        if (!imageBuffer) {
          return res.status(400).json({ error: 'No se recibió ninguna imagen para procesar.' });
        }

        const options = typeof req.body?.options === 'string' ? JSON.parse(req.body.options) : (req.body?.options || req.body || {});
        const originalSize = imageBuffer.length;

        // Initialize Sharp pipeline
        let pipeline = sharp(imageBuffer);
        const initialMeta = await pipeline.metadata();

        // 1. Orientation & Rotation
        if (options.rotate !== undefined && options.rotate !== null && options.rotate !== '') {
          const angle = parseInt(options.rotate, 10);
          if (!isNaN(angle) && angle !== 0) {
            pipeline = pipeline.rotate(angle);
          } else if (options.rotate === 'auto') {
            pipeline = pipeline.rotate(); // Auto-rotate using EXIF orientation
          }
        }

        if (options.flip === true || options.flip === 'true') {
          pipeline = pipeline.flip(); // Vertical flip
        }
        if (options.flop === true || options.flop === 'true') {
          pipeline = pipeline.flop(); // Horizontal mirror
        }

        // 2. Crop / Extraction
        if (options.crop && typeof options.crop === 'object') {
          const { left, top, width, height } = options.crop;
          if (width > 0 && height > 0) {
            pipeline = pipeline.extract({
              left: Math.max(0, parseInt(left, 10) || 0),
              top: Math.max(0, parseInt(top, 10) || 0),
              width: parseInt(width, 10),
              height: parseInt(height, 10)
            });
          }
        }

        // 3. Resize
        const targetWidth = parseInt(options.width, 10) || null;
        const targetHeight = parseInt(options.height, 10) || null;
        if (targetWidth || targetHeight) {
          const fitMode = options.fit || 'inside'; // cover, contain, fill, inside, outside
          pipeline = pipeline.resize({
            width: targetWidth,
            height: targetHeight,
            fit: fitMode,
            position: options.position || 'centre',
            withoutEnlargement: options.withoutEnlargement === true || options.withoutEnlargement === 'true',
            background: options.background || { r: 0, g: 0, b: 0, alpha: 0 }
          });
        }

        // 4. Color Adjustments & Tone
        const brightness = parseFloat(options.brightness);
        const saturation = parseFloat(options.saturation);
        const hue = parseFloat(options.hue);
        const lightness = parseFloat(options.lightness);

        if (!isNaN(brightness) || !isNaN(saturation) || !isNaN(hue) || !isNaN(lightness)) {
          pipeline = pipeline.modulate({
            brightness: !isNaN(brightness) ? brightness : 1,
            saturation: !isNaN(saturation) ? saturation : 1,
            hue: !isNaN(hue) ? hue : 0,
            lightness: !isNaN(lightness) ? lightness : 0
          });
        }

        // Grayscale
        if (options.grayscale === true || options.grayscale === 'true') {
          pipeline = pipeline.grayscale();
        }

        // Tint / Colorize
        if (options.tint && typeof options.tint === 'string') {
          pipeline = pipeline.tint(options.tint);
        }

        // Invert / Negate
        if (options.negate === true || options.negate === 'true') {
          pipeline = pipeline.negate({ alpha: false });
        }

        // Blur
        const blurSigma = parseFloat(options.blur);
        if (!isNaN(blurSigma) && blurSigma > 0.3) {
          pipeline = pipeline.blur(Math.min(blurSigma, 50));
        }

        // Sharpen
        const sharpenSigma = parseFloat(options.sharpen);
        if (!isNaN(sharpenSigma) && sharpenSigma > 0) {
          pipeline = pipeline.sharpen({ sigma: Math.min(sharpenSigma, 10) });
        }

        // Normalize (Auto Contrast)
        if (options.normalize === true || options.normalize === 'true') {
          pipeline = pipeline.normalize();
        }

        // Gamma correction
        const gammaVal = parseFloat(options.gamma);
        if (!isNaN(gammaVal) && gammaVal >= 1.0 && gammaVal <= 3.0) {
          pipeline = pipeline.gamma(gammaVal);
        }

        // Threshold (Binary B&W)
        const thresholdVal = parseInt(options.threshold, 10);
        if (!isNaN(thresholdVal) && thresholdVal >= 0 && thresholdVal <= 255) {
          pipeline = pipeline.threshold(thresholdVal);
        }

        // 5. Watermark Overlay (Text SVG or image)
        if (options.watermarkText && options.watermarkText.trim().length > 0) {
          const wmText = escapeXml(options.watermarkText.trim());
          const effWidth = targetWidth || initialMeta.width || 400;
          const effHeight = targetHeight || initialMeta.height || 400;
          const wmWidth = Math.max(40, Math.min(Math.floor(effWidth * 0.7), 500));
          const wmHeight = Math.max(20, Math.min(Math.floor(effHeight * 0.25), 120));
          const wmFontSize = Math.max(12, Math.min(parseInt(options.watermarkFontSize, 10) || 28, Math.floor(wmHeight * 0.6)));
          const wmColor = options.watermarkColor || '#ffffff';
          const wmOpacity = parseFloat(options.watermarkOpacity) || 0.7;
          const wmGravity = options.watermarkPosition || 'southeast'; // southeast, centre, northwest, etc.

          // Create dynamic adaptive SVG buffer for text overlay
          const textSvg = Buffer.from(`
            <svg width="${wmWidth}" height="${wmHeight}" viewBox="0 0 ${wmWidth} ${wmHeight}">
              <style>
                .text {
                  fill: ${wmColor};
                  fill-opacity: ${wmOpacity};
                  font-size: ${wmFontSize}px;
                  font-family: Arial, Helvetica, sans-serif;
                  font-weight: 700;
                  text-shadow: 1px 1px 3px rgba(0,0,0,0.8);
                }
              </style>
              <text x="50%" y="55%" text-anchor="middle" dominant-baseline="middle" class="text">${wmText}</text>
            </svg>
          `);

          pipeline = pipeline.composite([
            {
              input: textSvg,
              gravity: wmGravity
            }
          ]);
        }

        // 6. Format Conversion, Quality & Compression Settings
        const targetFormat = (options.format || initialMeta.format || 'webp').toLowerCase();
        const quality = parseInt(options.quality, 10) || 85;
        const lossless = options.lossless === true || options.lossless === 'true';
        const progressive = options.progressive === true || options.progressive === 'true';
        const effort = parseInt(options.effort, 10) || 4;

        if (targetFormat === 'webp') {
          pipeline = pipeline.webp({
            quality,
            lossless,
            effort: Math.min(Math.max(effort, 0), 6),
            smartSubsample: true
          });
        } else if (targetFormat === 'avif') {
          pipeline = pipeline.avif({
            quality,
            lossless,
            effort: Math.min(Math.max(effort, 0), 9),
            chromaSubsampling: '4:2:0'
          });
        } else if (targetFormat === 'jpeg' || targetFormat === 'jpg') {
          pipeline = pipeline.jpeg({
            quality,
            progressive,
            mozjpeg: true
          });
        } else if (targetFormat === 'png') {
          pipeline = pipeline.png({
            quality,
            progressive,
            compressionLevel: Math.min(Math.max(effort, 1), 9)
          });
        } else if (targetFormat === 'tiff') {
          pipeline = pipeline.tiff({
            quality,
            compression: 'deflate'
          });
        } else if (targetFormat === 'gif') {
          pipeline = pipeline.gif({});
        }

        // 7. Metadata Preservation or Stripping
        if (options.keepMetadata !== true && options.keepMetadata !== 'true') {
          // Sharp by default strips metadata unless .withMetadata() is called
        } else {
          pipeline = pipeline.withMetadata();
        }

        // 8. Execute transformation
        const outputBuffer = await pipeline.toBuffer();
        const outputMeta = await sharp(outputBuffer).metadata();
        const processedSize = outputBuffer.length;
        const savedBytes = originalSize - processedSize;
        const savingsPercent = originalSize > 0 ? ((savedBytes / originalSize) * 100).toFixed(1) : '0.0';

        const mimeType = `image/${targetFormat === 'jpg' ? 'jpeg' : targetFormat}`;
        const base64Url = `data:${mimeType};base64,${outputBuffer.toString('base64')}`;

        res.json({
          success: true,
          format: targetFormat,
          mimeType,
          originalSize,
          processedSize,
          savedBytes,
          savingsPercent,
          originalFormatted: `${(originalSize / 1024).toFixed(1)} KB`,
          processedFormatted: `${(processedSize / 1024).toFixed(1)} KB`,
          width: outputMeta.width,
          height: outputMeta.height,
          dataUrl: base64Url
        });
      } catch (err) {
        res.status(500).json({ error: `Error en procesamiento Sharp: ${err.message}` });
      }
    }
  },

  // Direct File Download Endpoint
  {
    method: 'post',
    path: '/api/download',
    middleware: upload.single('image'),
    handler: async (req, res) => {
      try {
        let imageBuffer = null;
        if (req.file) {
          imageBuffer = req.file.buffer;
        } else if (req.body?.base64) {
          const base64Data = req.body.base64.replace(/^data:image\/\w+;base64,/, '');
          imageBuffer = Buffer.from(base64Data, 'base64');
        }

        if (!imageBuffer) {
          return res.status(400).send('Imagen no proporcionada');
        }

        const format = (req.body?.format || 'webp').toLowerCase();
        const filename = req.body?.filename || `kyrn-optic-optimized.${format}`;
        const mimeType = `image/${format === 'jpg' ? 'jpeg' : format}`;

        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(imageBuffer);
      } catch (err) {
        res.status(500).send(`Error al descargar: ${err.message}`);
      }
    }
  }
];

export default routes;
