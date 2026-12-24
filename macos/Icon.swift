import AppKit
let icon = NSImage(contentsOfFile: "public/mark.svg")!
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
for edge in [16,32,128,256,512] {
    for scale in [1,2] {
        let n = edge * scale
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        let ctx = NSGraphicsContext(bitmapImageRep: rep)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = ctx
        let pad = CGFloat(n) * 0.085
        icon.draw(in: NSRect(x: pad, y: pad, width: CGFloat(n) - 2*pad, height: CGFloat(n) - 2*pad))
        NSGraphicsContext.restoreGraphicsState()
        let name = "icon_\(edge)x\(edge)" + (scale == 2 ? "@2x" : "") + ".png"
        try rep.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(name))
    }
}
