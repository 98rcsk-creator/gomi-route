import MapKit
import SwiftUI

struct GuidanceDestination: Equatable {
    let id: String
    let label: String
    let position: Position
}

struct GuidanceView: View {
    let destination: GuidanceDestination
    let location: CLLocation?
    @State private var route: MKRoute?
    @State private var camera: MapCameraPosition = .automatic
    @State private var isSearching = false
    @State private var message: String?
    @State private var directions: MKDirections?

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Apple マップの経路").font(.headline)
            Text(destination.label).font(.subheadline.bold())
            Text("表示された経路は次の地点までの参考です。")
                .font(.footnote).foregroundStyle(.secondary)

            Map(position: $camera, interactionModes: [.pan, .zoom]) {
                Marker(destination.label, coordinate: destination.position.coordinate)
                if let route {
                    MapPolyline(route.polyline).stroke(.blue, lineWidth: 5)
                }
                if let location {
                    Annotation("現在地", coordinate: location.coordinate) {
                        Circle().fill(.blue).frame(width: 16, height: 16)
                            .overlay(Circle().strokeBorder(.white, lineWidth: 2))
                    }
                }
            }
            .frame(height: 220)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .accessibilityLabel("次の地点への参考経路")

            Button(isSearching ? "経路を検索中…" : "現在地から経路を検索") {
                Task { await search() }
            }
            .buttonStyle(.borderedProminent)
            .disabled(isSearching || location == nil)
            if location == nil {
                Text("上の地図でGPS追従を開始すると検索できます。")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            if let message {
                Text(message).font(.footnote).foregroundStyle(.secondary)
            }
            if let route {
                Text("\(max(1, Int((route.expectedTravelTime / 60).rounded()))) 分 ／ \(route.distance.formatted(.number.precision(.fractionLength(0)))) m")
                    .font(.subheadline)
                DisclosureGroup("曲がり角の案内を見る") {
                    let instructions = route.steps.map(\.instructions).filter { !$0.isEmpty }
                    if instructions.isEmpty {
                        Text("この区間に個別案内はありません。").foregroundStyle(.secondary)
                    }
                    ForEach(Array(instructions.enumerated()), id: \.offset) { index, instruction in
                        Text("\(index + 1). \(instruction)")
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.vertical, 3)
                    }
                }
            }
        }
        .padding()
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
        .onAppear {
            camera = .region(MKCoordinateRegion(
                center: destination.position.coordinate,
                latitudinalMeters: 900,
                longitudinalMeters: 900
            ))
        }
        .onDisappear {
            directions?.cancel()
        }
    }

    @MainActor
    private func search() async {
        guard let location, Date().timeIntervalSince(location.timestamp) <= 15 else {
            message = "新しい現在地を取得してから検索してください。"
            return
        }
        isSearching = true
        message = nil
        route = nil
        defer {
            isSearching = false
            directions = nil
        }
        let request = MKDirections.Request()
        request.source = MKMapItem(placemark: MKPlacemark(coordinate: location.coordinate))
        request.destination = MKMapItem(placemark: MKPlacemark(coordinate: destination.position.coordinate))
        request.transportType = .automobile
        let requestDirections = MKDirections(request: request)
        directions = requestDirections
        do {
            let response = try await requestDirections.calculate()
            guard let result = response.routes.first else {
                message = "この地点までの経路が見つかりません。"
                return
            }
            route = result
            camera = .rect(result.polyline.boundingMapRect)
        } catch {
            message = "経路を取得できません。通信と現在地を確認してください。"
        }
    }
}
