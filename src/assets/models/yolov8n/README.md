# YOLOv8n Model for HaramBlur

This directory should contain the YOLOv8n model converted to TensorFlow.js format.

## Required Files

After conversion, you should have:
- `model.json` - TensorFlow.js graph model definition
- `group1-shard*.bin` - Model weight files (typically 4-6 shard files)

## How to Convert YOLOv8n to TensorFlow.js

### Option 1: Using Ultralytics Python Package

```bash
# Install required packages
pip install ultralytics tensorflowjs

# Export YOLOv8n to TensorFlow SavedModel format
yolo export model=yolov8n.pt format=saved_model

# Convert to TensorFlow.js
tensorflowjs_converter \
    --input_format=tf_saved_model \
    --output_format=tfjs_graph_model \
    --signature_name=serving_default \
    --saved_model_tags=serve \
    yolov8n_saved_model \
    ./
```

### Option 2: Download Pre-converted Model

Search for "YOLOv8n TensorFlow.js" on GitHub or model repositories. Some community members may have already converted the model.

### Option 3: Using Online Converters

Some websites offer ONNX to TensorFlow.js conversion services (use with caution).

## Verification

After conversion, verify you have:
1. **model.json** - Should be ~50-100KB
2. **Shard files** - Total size should be approximately 6-12MB

## Model Format

YOLOv8n TensorFlow.js output format:
- **Input shape**: `[1, 640, 640, 3]` (NHWC format)
- **Input type**: float32, normalized to [0, 1]
- **Output shape**: `[1, 84, 8400]`
  - 84 = 4 (bbox coordinates) + 80 (COCO class scores)
  - 8400 = number of detection candidates

## Testing

Once you've added the model files here, you can test the extension:

1. Load the extension in Firefox (about:debugging → This Firefox → Load Temporary Add-on)
2. Open the browser console and look for "HB==YOLOv8n model loaded"
3. Visit a website with images and check if detection works

## Troubleshooting

### Model fails to load
- Check that model.json and all shard files are in this directory
- Verify file paths in model.json match the shard file names
- Check browser console for specific error messages

### Detection not working
- Verify model output shape matches `[1, 84, 8400]`
- Check that preprocessing (letterbox resize, normalization) is working
- Use browser DevTools to inspect tensor shapes during detection

## Alternative: Use a Different YOLOv8 Variant

If YOLOv8n is too large or slow:
- **YOLOv8n**: ~6MB, fastest
- **YOLOv8s**: ~22MB, more accurate
- **YOLOv8m**: ~50MB, much more accurate

Just update the model name in the conversion commands above.

## Resources

- [Ultralytics YOLOv8 Documentation](https://docs.ultralytics.com/)
- [TensorFlow.js Converter](https://github.com/tensorflow/tfjs/tree/master/tfjs-converter)
- [COCO Dataset Classes](https://cocodataset.org/#explore)
