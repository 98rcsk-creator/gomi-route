import Foundation
import CoreLocation
import SwiftUI

struct Position: Codable, Equatable {
    let latitude: Double
    let longitude: Double

    init(_ coordinate: CLLocationCoordinate2D) {
        latitude = coordinate.latitude
        longitude = coordinate.longitude
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.singleValueContainer()
        let pair = try values.decode([Double].self)
        guard pair.count == 2, pair.allSatisfy(\.isFinite),
              abs(pair[0]) <= 90, abs(pair[1]) <= 180 else {
            throw DecodingError.dataCorruptedError(in: values, debugDescription: "Invalid route coordinate")
        }
        latitude = pair[0]
        longitude = pair[1]
    }

    func encode(to encoder: Encoder) throws {
        var values = encoder.singleValueContainer()
        try values.encode([latitude, longitude])
    }

    var coordinate: CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
    }
}

struct RouteDepot: Decodable {
    let name: String
    let position: Position
}

struct CollectionStop: Decodable, Identifiable {
    let id: String
    let name: String
    let position: Position
    let via: [Position]?
}

struct CollectionDay: Decodable, Identifiable {
    let id: String
    let day: String
    let area: String
    let kind: String
    let color: String
    let stops: [CollectionStop]
    let returnVia: [Position]?

    var tint: Color {
        let rgb = UInt32(color.dropFirst(), radix: 16) ?? 0x1558ad
        return Color(
            red: Double((rgb >> 16) & 255) / 255,
            green: Double((rgb >> 8) & 255) / 255,
            blue: Double(rgb & 255) / 255
        )
    }

    func registeredLine(from depot: Position) -> [Position] {
        var line = [depot]
        for stop in stops {
            line.append(contentsOf: stop.via ?? [])
            line.append(stop.position)
        }
        line.append(contentsOf: returnVia ?? [])
        line.append(depot)
        return line
    }
}

struct RouteCatalog: Decodable {
    let depot: RouteDepot
    let routes: [CollectionDay]

    static func load() throws -> Self {
        guard let url = Bundle.main.url(forResource: "routes", withExtension: "json") else {
            throw CocoaError(.fileNoSuchFile)
        }
        return try JSONDecoder().decode(Self.self, from: Data(contentsOf: url))
    }

    func currentDay() -> CollectionDay? {
        var calendar = Calendar(identifier: .gregorian)
        if let tokyo = TimeZone(identifier: "Asia/Tokyo") {
            calendar.timeZone = tokyo
        }
        let weekday = calendar.component(.weekday, from: Date())
        let index = (2...6).contains(weekday) ? weekday - 2 : 0
        return routes.indices.contains(index) ? routes[index] : routes.first
    }
}

struct DrawnPoint: Codable, Identifiable {
    var id = UUID()
    let position: Position
    let isCollectionStop: Bool
}

struct SavedDay: Codable {
    var points: [DrawnPoint] = []
    var checked: Set<String> = []
}

final class SavedRoutes: ObservableObject {
    @Published private(set) var days: [String: SavedDay]
    @Published private(set) var saveError = false
    private static let key = "collection-route.native.v1"

    init() {
        if let data = UserDefaults.standard.data(forKey: Self.key),
           let saved = try? JSONDecoder().decode([String: SavedDay].self, from: data) {
            days = saved
        } else {
            days = [:]
        }
    }

    func update(_ id: String, _ change: (inout SavedDay) -> Void) {
        var updated = days
        change(&updated[id, default: SavedDay()])
        do {
            let data = try JSONEncoder().encode(updated)
            UserDefaults.standard.set(data, forKey: Self.key)
            days = updated
            saveError = false
        } catch {
            saveError = true
        }
    }
}
