import XCTest
@testable import DetoxCore

/// Dieselben Fälle wie tests/detoxPlaene.test.ts am iPhone, dazu was nur der Mac kann.
final class DetoxCoreTests: XCTestCase {
  let day = DayTimes(start: "08:00", end: "18:00")
  var cal: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = TimeZone(identifier: "Europe/Berlin")!
    return c
  }()

  func plan(_ f: (inout Plan) -> Void = { _ in }) -> Plan {
    var p = Plan(id: "p", name: "Test", apps: ["com.tinyspeck.slackmacgap"])
    f(&p)
    return p
  }

  /// 2026-12-30 ist ein Mittwoch
  func at(_ s: String) -> Date {
    let f = DateFormatter()
    f.calendar = cal
    f.timeZone = cal.timeZone
    f.dateFormat = "yyyy-MM-dd'T'HH:mm"
    return f.date(from: s)!
  }

  func testBisFeierabendNurWerktags() {
    XCTAssertTrue(isRunning(plan(), now: at("2026-12-30T10:00"), day: day, calendar: cal))
    XCTAssertFalse(isRunning(plan(), now: at("2026-12-30T18:00"), day: day, calendar: cal))
    XCTAssertFalse(isRunning(plan(), now: at("2027-01-02T10:00"), day: day, calendar: cal))
  }

  func testAbFeierabendUeberMitternacht() {
    let p = plan { $0.mode = .fromEvening }
    XCTAssertTrue(isRunning(p, now: at("2026-12-30T23:00"), day: day, calendar: cal))
    XCTAssertTrue(isRunning(p, now: at("2026-12-31T07:59"), day: day, calendar: cal))
    XCTAssertTrue(isRunning(p, now: at("2027-01-02T07:00"), day: day, calendar: cal))
    XCTAssertFalse(isRunning(p, now: at("2027-01-02T20:00"), day: day, calendar: cal))
    XCTAssertFalse(isRunning(p, now: at("2027-01-04T07:00"), day: day, calendar: cal))
  }

  func testImmerAusGiltBisMitternacht() {
    let p = plan { $0.mode = .always; $0.on = false; $0.offFrom = self.at("2026-12-31T00:00") }
    XCTAssertTrue(isRunning(p, now: at("2026-12-30T23:30"), day: day, calendar: cal))
    XCTAssertFalse(isRunning(p, now: at("2026-12-31T00:01"), day: day, calendar: cal))
  }

  func testEndeDerSperre() {
    XCTAssertEqual(periodEnd(plan(), now: at("2026-12-30T10:00"), day: day, calendar: cal), at("2026-12-30T18:00"))
    let p = plan { $0.mode = .fromEvening }
    XCTAssertEqual(periodEnd(p, now: at("2026-12-31T07:00"), day: day, calendar: cal), at("2026-12-31T08:00"))
    XCTAssertEqual(periodEnd(p, now: at("2026-12-30T23:00"), day: day, calendar: cal), at("2026-12-31T08:00"))
  }

  func testLaufendeSperreLaesstSichNichtLockern() {
    let now = at("2026-12-30T10:00")
    let current = Config(plans: [plan { $0.sites = ["instagram.com"] }], day: day)
    var loose = current
    loose.plans[0].on = false
    loose.plans[0].apps = []
    loose.plans[0].sites = []
    loose.plans[0].mode = .times
    loose.plans[0].from = "09:00"
    loose.plans[0].to = "09:30"
    loose.day = DayTimes(start: "08:00", end: "09:00")
    let r = acceptChange(current: current, proposed: loose, now: now, calendar: cal)
    XCTAssertEqual(r.plans[0].on, true)
    XCTAssertEqual(r.plans[0].mode, .untilEvening)
    XCTAssertEqual(r.plans[0].apps, ["com.tinyspeck.slackmacgap"])
    XCTAssertEqual(r.plans[0].sites, ["instagram.com"])
    XCTAssertEqual(r.day, day)
    // Löschen geht auch nicht
    XCTAssertEqual(acceptChange(current: current, proposed: Config(day: day), now: now, calendar: cal).plans.count, 1)
  }

  func testStrengerGehtImmer() {
    let now = at("2026-12-30T10:00")
    let current = Config(plans: [plan()], day: day)
    var strict = current
    strict.plans[0].apps.append("com.apple.Safari")
    strict.plans[0].sites = ["youtube.com"]
    let r = acceptChange(current: current, proposed: strict, now: now, calendar: cal)
    XCTAssertEqual(Set(r.plans[0].apps), ["com.tinyspeck.slackmacgap", "com.apple.Safari"])
    XCTAssertEqual(r.plans[0].sites, ["youtube.com"])
  }

  func testAusserhalbDerZeitFreiAenderbar() {
    let now = at("2026-12-30T19:00")
    let current = Config(plans: [plan()], day: day)
    var off = current
    off.plans[0].on = false
    XCTAssertEqual(acceptChange(current: current, proposed: off, now: now, calendar: cal).plans[0].on, false)
    XCTAssertTrue(acceptChange(current: current, proposed: Config(day: day), now: now, calendar: cal).plans.isEmpty)
  }

  func testImmerAusschaltenAbMitternacht() {
    let now = at("2026-12-30T10:00")
    let current = Config(plans: [plan { $0.mode = .always }], day: day)
    var off = current
    off.plans[0].on = false
    let r = acceptChange(current: current, proposed: off, now: now, calendar: cal)
    XCTAssertEqual(r.plans[0].offFrom, at("2026-12-31T00:00"))
    XCTAssertTrue(r.isBlocking(r.plans[0], now: at("2026-12-30T23:59"), calendar: cal))
    XCTAssertFalse(r.isBlocking(r.plans[0], now: at("2026-12-31T00:00"), calendar: cal))
  }

  func testFreigabeNurUeberNotfall() {
    let now = at("2026-12-30T10:00")
    let current = Config(plans: [plan()], day: day)
    var sneaky = current
    sneaky.plans[0].releasedUntil = at("2026-12-30T18:00")
    XCTAssertNil(acceptChange(current: current, proposed: sneaky, now: now, calendar: cal).plans[0].releasedUntil)
  }

  func testAufschubEinmalJeSperrzeit() {
    let now = at("2026-12-30T10:00")
    let c = Config(plans: [plan()], day: day)
    let once = grantDelay(c, planId: "p", now: now, calendar: cal)!
    XCTAssertFalse(once.isBlocking(once.plans[0], now: at("2026-12-30T10:04"), calendar: cal))
    XCTAssertTrue(once.isBlocking(once.plans[0], now: at("2026-12-30T10:05"), calendar: cal))
    XCTAssertNil(grantDelay(once, planId: "p", now: at("2026-12-30T12:00"), calendar: cal))
    // Am nächsten Tag wieder
    XCTAssertNotNil(grantDelay(once, planId: "p", now: at("2026-12-31T10:00"), calendar: cal))
    // Ohne Aufschub eingestellt: keiner
    XCTAssertNil(grantDelay(Config(plans: [plan { $0.delayMinutes = 0 }], day: day), planId: "p", now: now, calendar: cal))
  }

  func testGesperrteAppsUndWebseiten() {
    let c = Config(plans: [plan { $0.sites = ["https://www.Instagram.com/explore", "kaputt"] }], day: day)
    XCTAssertEqual(c.blockedApps(now: at("2026-12-30T10:00"), calendar: cal), ["com.tinyspeck.slackmacgap"])
    XCTAssertEqual(c.blockedSites(now: at("2026-12-30T10:00"), calendar: cal), ["instagram.com", "www.instagram.com"])
    XCTAssertTrue(c.blockedSites(now: at("2026-12-30T19:00"), calendar: cal).isEmpty)
  }

  func testHostsAbschnitt() {
    let orig = "127.0.0.1\tlocalhost\n::1\tlocalhost\n"
    let on = Hosts.apply(orig, sites: ["instagram.com"])
    XCTAssertTrue(on.hasPrefix(orig))
    XCTAssertTrue(on.contains("0.0.0.0\tinstagram.com"))
    XCTAssertEqual(Hosts.apply(on, sites: []), orig)
    XCTAssertEqual(Hosts.apply(on, sites: ["instagram.com"]), on)
  }
}

final class DescribeTests: XCTestCase {
  func testWieAmIPhone() {
    var p = Plan(id: "p", name: "Test", apps: ["a", "b", "c"])
    XCTAssertEqual(describe(p), "Mo–Fr, Tagesbeginn bis Feierabend · 3 Apps")
    p.mode = .times
    p.from = "22:00"
    p.to = "07:00"
    p.sites = ["instagram.com"]
    XCTAssertEqual(describe(p), "Mo–Fr, 22:00 bis 7:00 · 3 Apps · 1 Webseite")
    XCTAssertEqual(describeDays([6, 0]), "Sa, So")
    XCTAssertEqual(describeDays([1, 3, 5]), "Mo, Mi, Fr")
  }
}

final class ReleaseTests: XCTestCase {
  func testFreigabeEinmalBisZumEnde() {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = TimeZone(identifier: "Europe/Berlin")!
    let now = cal.date(from: DateComponents(year: 2026, month: 12, day: 30, hour: 10))!
    let c = Config(plans: [Plan(id: "p", name: "Test", apps: ["a"])], day: .standard)
    XCTAssertNil(applyRelease(c, planId: "p", releaseId: "r", serverStatus: "offen", now: now, calendar: cal))
    let freed = applyRelease(c, planId: "p", releaseId: "r", serverStatus: "frei", now: now, calendar: cal)!
    XCTAssertFalse(freed.isBlocking(freed.plans[0], now: now, calendar: cal))
    XCTAssertEqual(freed.plans[0].releasedUntil, cal.date(from: DateComponents(year: 2026, month: 12, day: 30, hour: 18)))
    // Dieselbe Freigabe ein zweites Mal: nein
    XCTAssertNil(applyRelease(freed, planId: "p", releaseId: "r", serverStatus: "frei", now: now, calendar: cal))
    XCTAssertEqual(Server.token(fromLink: "https://app.kiezcoins.de/detox/vertrauen?t=abcDEF1234567890xy"), "abcDEF1234567890xy")
  }
}
