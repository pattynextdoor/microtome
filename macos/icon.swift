import AppKit

let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let side = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: side, pixelsHigh: side,
                                     bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                     colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        let context = NSGraphicsContext(bitmapImageRep: bitmap)!.cgContext
        context.scaleBy(x: CGFloat(side) / 64, y: CGFloat(side) / 64)
        context.setFillColor(CGColor(red: 0.063, green: 0.071, blue: 0.078, alpha: 1))
        context.addPath(CGPath(roundedRect: CGRect(x: 5, y: 5, width: 54, height: 54),
                               cornerWidth: 12, cornerHeight: 12, transform: nil))
        context.fillPath()
        context.setLineJoin(.round)
        context.setLineCap(.round)
        context.setLineWidth(size == 16 ? 3 : 2.25)
        context.setStrokeColor(CGColor(red: 1, green: 0.275, blue: 0.392, alpha: 1))
        for y: CGFloat in [26, 33, 40] {
            context.move(to: CGPoint(x: 14, y: y))
            context.addLine(to: CGPoint(x: 32, y: y - 10))
            context.addLine(to: CGPoint(x: 50, y: y))
            if y == 40 {
                context.addLine(to: CGPoint(x: 32, y: 50))
                context.closePath()
            }
            context.strokePath()
        }
        context.setStrokeColor(CGColor(gray: 0.96, alpha: 1))
        context.move(to: CGPoint(x: 14, y: 14))
        context.addLine(to: CGPoint(x: 50, y: 35))
        context.strokePath()
        let name = "icon_\(size)x\(size)\(scale == 2 ? "@2x" : "").png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
    }
}
