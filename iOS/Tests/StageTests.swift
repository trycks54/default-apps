import XCTest

final class StageTests: XCTestCase {
  func testTools() {
    let app = XCUIApplication()
    app.launch()
    XCTAssertTrue(app.buttons["Calculator"].waitForExistence(timeout: 8))
    app.buttons["Calculator"].tap()
    for key in ["6", "+", "7", "="] { app.staticTexts[key].tap() }
    XCTAssertTrue(app.staticTexts["13"].waitForExistence(timeout: 3))
    for key in ["AC", "1", "0", "0", "0", "0"] { app.staticTexts[key].tap() }
    app.staticTexts["="].press(forDuration: 0.85)
    for key in ["1", "2", "3"] { app.staticTexts[key].tap() }
    app.staticTexts["+"].press(forDuration: 0.85)
    for key in ["5", "5", "5", "5", "="] { app.staticTexts[key].tap() }
    XCTAssertTrue(app.staticTexts["10000"].waitForExistence(timeout: 3))
    app.buttons["Apps"].tap()
    app.buttons["Clock"].tap()
    app.buttons["Start"].tap()
    app.buttons["Lap"].tap()
    XCTAssertTrue(app.staticTexts["Lap 1"].exists)
    app.buttons["Stop"].tap()
    app.buttons["Apps"].tap()
    app.buttons["Notes"].tap()
    XCTAssertTrue(app.textViews.firstMatch.waitForExistence(timeout: 4))
    app.textViews.firstMatch.tap()
    app.textViews.firstMatch.typeText("Test draft")
    app.images["Back"].firstMatch.tap()
    app.buttons["Classic"].tap()
    XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 5))
    XCTAssertTrue(app.webViews.buttons["Calculator"].firstMatch.waitForExistence(timeout: 10))
    app.webViews.buttons["Notes"].firstMatch.tap()
    XCTAssertTrue(app.webViews.buttons["New note"].firstMatch.waitForExistence(timeout: 5))
  }
}
