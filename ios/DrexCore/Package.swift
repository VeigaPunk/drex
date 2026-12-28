// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "DrexCore",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "DrexCore", targets: ["DrexCore"])],
    targets: [
        .target(name: "DrexCore"),
        .testTarget(name: "DrexCoreTests", dependencies: ["DrexCore"]),
    ]
)
