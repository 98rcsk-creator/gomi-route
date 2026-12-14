import CoreLocation
import Foundation
import Combine

final class LocationTracker: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published private(set) var fix: CLLocation?
    @Published private(set) var isTracking = false
    @Published private(set) var message: String?
    private let manager = CLLocationManager()

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
    }

    func start() {
        isTracking = true
        applyAuthorization(manager.authorizationStatus)
    }

    func stop(_ message: String? = nil) {
        manager.stopUpdatingLocation()
        isTracking = false
        fix = nil
        self.message = message
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard isTracking else { return }
        applyAuthorization(manager.authorizationStatus)
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard isTracking, let location = locations.last,
              location.horizontalAccuracy >= 0,
              Date().timeIntervalSince(location.timestamp) <= 15,
              fix.map({ location.timestamp >= $0.timestamp }) ?? true else { return }
        fix = location
        message = nil
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard isTracking else { return }
        if (error as? CLError)?.code == .denied {
            stop("位置情報を許可してください。")
        } else {
            fix = nil
            message = "位置情報を取得できません。"
        }
    }

    private func applyAuthorization(_ status: CLAuthorizationStatus) {
        switch status {
        case .notDetermined:
            message = "位置情報の許可を待っています。"
            manager.requestWhenInUseAuthorization()
        case .authorizedAlways, .authorizedWhenInUse:
            message = "位置情報を取得中…"
            manager.startUpdatingLocation()
        case .restricted, .denied:
            stop("位置情報を許可してください。")
        @unknown default:
            stop("位置情報を取得できません。")
        }
    }
}
