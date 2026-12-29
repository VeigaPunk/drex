import UIKit
import XCTest

/// Uses the app as a person would: the sample data, and this repository's own server running on the Mac.
final class DrexUITests: XCTestCase {
    private let app = XCUIApplication()
    private let env = ProcessInfo.processInfo.environment

    override func setUp() {
        continueAfterFailure = false
        addTeardownBlock { @MainActor [self] in if testRun?.hasSucceeded == false { shot("FAIL-" + name.filter { $0.isLetter || $0.isNumber }) } }
    }

    private func launch(fresh: Bool = true, language: String = "en", dark: Bool = false) {
        XCUIDevice.shared.appearance = dark ? .dark : .light
        app.launchArguments = (fresh ? ["-fresh"] : []) + ["-AppleLanguages", "(\(language))"]
        app.launch()
    }
    private func some(_ text: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ OR value CONTAINS %@", text, text)).firstMatch
    }
    @discardableResult
    private func see(_ text: String, _ timeout: TimeInterval = 40, file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let e = some(text)
        XCTAssertTrue(e.waitForExistence(timeout: timeout), "no \"\(text)\" on screen", file: file, line: line)
        return e
    }
    /// The button, after scrolling to it.
    private func button(_ label: String, file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let b = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label)).firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 30), "no button \"\(label)\"", file: file, line: line)
        for _ in 0..<5 where !b.isHittable { app.swipeUp(velocity: .slow) }
        return b
    }
    private func tab(_ label: String) { app.tabBars.buttons[label].tap() }
    private func type(_ text: String, into label: String) {
        let f = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@ AND (elementType == %d OR elementType == %d)", label, XCUIElement.ElementType.textField.rawValue, XCUIElement.ElementType.secureTextField.rawValue)).firstMatch
        XCTAssertTrue(f.waitForExistence(timeout: 20), "no field \"\(label)\"")
        for _ in 0..<3 where !f.isHittable { app.swipeUp(velocity: .slow) }
        f.tap()
        let lesson = app.buttons["Continue"]
        if app.keyboards.firstMatch.waitForExistence(timeout: 5), lesson.exists, some("sliding your finger").exists { lesson.tap() }
        f.typeText(text)
    }
    /// The page moves while the keyboard leaves, and a tap can land beside the button then.
    private func connect() {
        if app.keyboards.buttons["Return"].exists { app.keyboards.buttons["Return"].tap() }
        _ = app.keyboards.firstMatch.waitForNonExistence(timeout: 5)
        Thread.sleep(forTimeInterval: 1)
        button("Connect").tap()
    }
    private func shot(_ name: String) {
        guard let dir = env["SHOTS_DIR"] else { return }
        Thread.sleep(forTimeInterval: 1)
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: dir).appendingPathComponent(name + ".png"))
    }

    func test1Sample() {
        launch()
        see("Your Pix history, as a log.")
        shot("01-start")
        button("Explore sample data").tap()
        see("All time")
        see("SAMPLE")
        shot("02-history")
        app.swipeUp(); app.swipeUp()
        shot("03-older")
        app.swipeDown(velocity: .fast); app.swipeDown(velocity: .fast)

        app.buttons["Filters"].firstMatch.tap()
        see("Last 30 days")
        button("Refund").tap()
        shot("04-filters")
        button("Apply").tap()
        see("Remove filter Refund")
        shot("05-refunds")
        app.scrollViews.buttons.matching(NSPredicate(format: "label CONTAINS 'Refund' AND label CONTAINS 'R$'")).firstMatch.tap()
        see("Pix id (endToEndId)")
        shot("06-detail")
        app.swipeUp()
        shot("07-fields")
        app.swipeUp()
        button("Original payload").tap()
        shot("08-payload")
        app.navigationBars.buttons.firstMatch.tap()
        button("Remove filter Refund").tap()
        see("All time")

        // A movement without its Pix id, and what is said about it.
        some("without a receipt yet").tap()
        see("Open Finance reports these movements")
        shot("09-unconfirmed")
        button("Link to an entry").tap()
        see("closest in time first")
        shot("10-link")
        button("Cancel").tap()
    }

    func test2AccountsAndExport() {
        launch(dark: true)
        button("Explore sample data").tap()
        see("All time")
        shot("20-history-dark")
        tab("Accounts")
        button("Connect account").tap()
        button("Choose the bank").tap()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 20))
        search.tap()
        search.typeText("inter")
        shot("21-banks")
        button("Inter").tap()
        type("Reserva", into: "Label")
        shot("22-connect")
        app.swipeUp()
        shot("23-connect")
        button("Connect account").tap()
        see("Reserva is connected")
        shot("24-token")
        button("Done").tap()
        see("Reserva")
        shot("25-accounts")

        tab("Export")
        button(".csv").tap()
        shot("26-export")
        button("Export and share").tap()
        let close = app.buttons["Close"].firstMatch
        XCTAssertTrue(close.waitForExistence(timeout: 30) || app.otherElements["ActivityListView"].exists, "no share sheet")
        shot("27-share")
        if close.exists { close.tap() } else { app.swipeDown(velocity: .fast) }
        see("drex-2")
        button(".sqlite").tap()
        button("Export and share").tap()
        if close.waitForExistence(timeout: 30) { close.tap() } else { app.swipeDown(velocity: .fast) }
        see(".sqlite")
        app.buttons["Agent access"].tap()
        button("Create read-only token").tap()
        see("Agent token created")
        shot("28-agent")
        button("Done").tap()
        see("my agent")
        tab("Settings")
        see("Sample data on this phone")
        shot("29-settings")
        button("Sign out").tap()
        app.alerts.buttons["Sign out"].tap()
        see("Your Pix history, as a log.")
    }

    private let receipt = """
    Comprovante Pix
    Pix enviado
    Valor: R$ 42,50
    Data: 06/12/2026 13:34:10
    Destino
    Nome: RAFAEL OLIVEIRA
    CPF/CNPJ: ***.321.654-**
    Instituição: BCO C6 S.A.
    Origem
    Nome: MARIA DA SILVA
    CPF/CNPJ: 123.456.789-09
    Instituição: ITAÚ UNIBANCO S.A.
    ID da transação: E60701190202612061634A2C4E6G8J2K
    """

    /// Scrolls down the history to an entry: the receipt is from weeks before the newest ones.
    @discardableResult
    private func older(_ part: String, line: UInt = #line) -> XCUIElement {
        let entry = some(part)
        for _ in 0 ..< 12 where !(entry.exists && entry.frame.maxY < app.frame.height - 110) { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(entry.exists, "no “\(part)” in the history", line: line)
        return entry
    }

    /// The first of a receipt's two ways in: copied text. Then the same one as a picture, which is already there.
    func test3RealServer() throws {
        guard let server = env["DREX_URL"], let token = env["DREX_TOKEN"] else { throw XCTSkip("no server") }
        launch()
        button("Connect to a server").tap()
        type(server, into: "Server address")
        type("drx_owner_wrong", into: "Owner token")
        connect()
        see("The server does not accept this token")
        shot("30-refused")
        app.terminate()
        launch()
        button("Connect to a server").tap()
        type(server, into: "Server address")
        type(token, into: "Owner token")
        connect()
        see("All time", 60)
        XCTAssertFalse(some("SAMPLE").exists)
        shot("31-connected")

        UIPasteboard.general.string = receipt
        let plus = app.buttons["Add receipt"].firstMatch
        // iOS sees a filled-in secret field and offers to save a password, some seconds later.
        let later = app.buttons["Not Now"].firstMatch
        if later.waitForExistence(timeout: 15) { later.tap() }
        plus.tap()
        // A tap is lost while that question is still sliding away.
        if !some("Paste").waitForExistence(timeout: 5) { plus.tap() }
        shot("32-add")
        button("Paste").tap()
        see("Into which account?")
        button("Itaú empresa").tap()
        shot("33-choose")
        button("Read receipt").tap()
        see("New entry", 60)
        see("RAFAEL OLIVEIRA")
        shot("34-review")
        button("Save to history").tap()
        see("Added to history")
        button("Open history").tap()
        see("All time")
        older("RAFAEL OLIVEIRA")

        UIPasteboard.general.image = picture(of: receipt)
        button("Add receipt").tap()
        button("Paste").tap()
        see("The text is read on this phone")
        button("Read receipt").tap()
        // Found again under the same id: every character was read right.
        see("Already in history", 90)
        see("Compare it with the receipt")
        shot("35-picture")
        button("Close").tap()

        // The token is still there after the app was closed.
        app.terminate()
        launch(fresh: false)
        see("All time", 60)
        older("RAFAEL OLIVEIRA").tap()
        see("Pix id (endToEndId)")
        app.navigationBars.buttons.firstMatch.tap()
        for _ in 0 ..< 4 { app.swipeDown(velocity: .fast) }
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 20))
        search.tap()
        search.typeText("rafael")
        see("1 Pix")
        shot("36-search")
    }

    func test4Portuguese() {
        launch(language: "pt-BR")
        see("Seu histórico de Pix")
        shot("40-inicio")
        button("Ver dados de exemplo").tap()
        XCTAssertTrue(app.tabBars.buttons["Histórico"].waitForExistence(timeout: 30))
        shot("41-historico")
        tab("Contas")
        shot("42-contas")
    }

    private func picture(of text: String) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: CGSize(width: 1080, height: 1400), format: format).image { c in
            UIColor.white.setFill()
            c.fill(CGRect(x: 0, y: 0, width: 1080, height: 1400))
            for (i, l) in text.split(separator: "\n").enumerated() {
                (l as NSString).draw(at: CGPoint(x: 50, y: 60 + 90 * CGFloat(i)), withAttributes: [.font: UIFont.systemFont(ofSize: 34), .foregroundColor: UIColor.black])
            }
        }
    }
}
