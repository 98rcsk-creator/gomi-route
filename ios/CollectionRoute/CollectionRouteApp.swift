import SwiftUI
import MapKit

@main
struct CollectionRouteApp: App {
    private let catalog = try? RouteCatalog.load()

    var body: some Scene {
        WindowGroup {
            if let catalog, let day = catalog.currentDay() {
                CollectionRouteView(catalog: catalog, startingDay: day)
            } else {
                ContentUnavailableView("ルートを読み込めません", systemImage: "map")
            }
        }
    }
}

struct CollectionRouteView: View {
    let catalog: RouteCatalog
    @StateObject private var store = SavedRoutes()
    @StateObject private var tracker = LocationTracker()
    @Environment(\.scenePhase) private var scenePhase
    @State private var day: CollectionDay
    @State private var camera: MapCameraPosition = .automatic
    @State private var draft: [DrawnPoint]?
    @State private var passagePoint = false
    @State private var discardAlert: CollectionDay?
    @State private var confirmRemoval = false
    @State private var confirmReset = false

    init(catalog: RouteCatalog, startingDay: CollectionDay) {
        self.catalog = catalog
        _day = State(initialValue: startingDay)
    }

    private var saved: SavedDay { store.days[day.id] ?? SavedDay() }
    private var isEditing: Bool { draft != nil }

    private var drawing: [DrawnPoint]? {
        draft ?? (saved.points.isEmpty ? nil : saved.points)
    }

    private var recoveryStops: [CollectionStop] {
        guard let drawing else { return day.stops }
        return drawing.filter(\.isCollectionStop).enumerated().map { index, point in
            CollectionStop(id: point.id.uuidString, name: "手描き地点 \(index + 1)", position: point.position, via: nil)
        }
    }

    private var line: [Position] {
        if let drawing, !drawing.isEmpty { return drawing.map(\.position) }
        return day.registeredLine(from: catalog.depot.position)
    }

    private var destination: GuidanceDestination {
        if let stop = recoveryStops.first(where: { !saved.checked.contains($0.id) }) {
            return GuidanceDestination(id: stop.id, label: stop.name, position: stop.position)
        }
        if let end = drawing?.last {
            return GuidanceDestination(id: end.id.uuidString + ":end", label: "手描きルートの終点", position: end.position)
        }
        return GuidanceDestination(id: "depot", label: catalog.depot.name, position: catalog.depot.position)
    }

    private var completed: Int { recoveryStops.filter { saved.checked.contains($0.id) }.count }
    private var progress: Int {
        recoveryStops.isEmpty ? 0 : Int((Double(completed) / Double(recoveryStops.count) * 100).rounded())
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    DisclosureGroup("はじめて使う方へ") {
                        VStack(alignment: .leading, spacing: 5) {
                            Label("曜日を選ぶ", systemImage: "1.circle")
                            Label("登録ルートと案内を確認", systemImage: "2.circle")
                            Label("回収した地点をチェック", systemImage: "3.circle")
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.top, 10)
                    }
                    .padding()
                    .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))

                    weekdayPicker
                    routePanel
                    if !isEditing {
                        GuidanceView(destination: destination, location: tracker.fix)
                            .id(GuidanceKey(day: day.id, destination: destination))
                    }
                    checklist
                    Text("京都市の仮ルートです。収集車の通行可否は未確認です。")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                .padding()
            }
            .navigationTitle("ごみ収集ルート管理")
            .navigationBarTitleDisplayMode(.inline)
            .tint(Color(red: 0.08, green: 0.34, blue: 0.68))
        }
        .onAppear { fitRoute() }
        .onReceive(tracker.$fix) { location in
            guard let location, !isEditing else { return }
            camera = .region(MKCoordinateRegion(
                center: location.coordinate,
                latitudinalMeters: 850,
                longitudinalMeters: 850
            ))
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background && tracker.isTracking {
                tracker.stop("画面を離れたため、GPS追従を停止しました。")
            }
        }
        .confirmationDialog("編集中の線を破棄しますか？", isPresented: Binding(
            get: { discardAlert != nil },
            set: { if !$0 { discardAlert = nil } }
        ), titleVisibility: .visible, presenting: discardAlert) { pendingDay in
            Button("破棄して曜日を変える", role: .destructive) { selectDay(pendingDay) }
        }
        .confirmationDialog("手描きの線を削除しますか？", isPresented: $confirmRemoval, titleVisibility: .visible) {
            Button("線を削除", role: .destructive) {
                store.update(day.id) { savedDay in
                    for point in savedDay.points { savedDay.checked.remove(point.id.uuidString) }
                    savedDay.points.removeAll()
                }
                fitRoute()
            }
        }
        .confirmationDialog("表示中の回収チェックを解除しますか？", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("チェックを解除", role: .destructive) {
                let stopIDs = Set(recoveryStops.map(\.id))
                store.update(day.id) { $0.checked.subtract(stopIDs) }
            }
        }
    }

    private var weekdayPicker: some View {
        HStack(spacing: 7) {
            ForEach(catalog.routes) { candidate in
                Button {
                    if candidate.id == day.id { return }
                    if isEditing { discardAlert = candidate }
                    else { selectDay(candidate) }
                } label: {
                    Text(candidate.day)
                        .fontWeight(.semibold)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .foregroundStyle(candidate.id == day.id ? Color.white : Color.primary)
                        .background(candidate.id == day.id ? Color.accentColor : Color.accentColor.opacity(0.10), in: RoundedRectangle(cornerRadius: 10))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("\(candidate.day)曜日")
                .accessibilityAddTraits(candidate.id == day.id ? .isSelected : [])
            }
        }
    }

    private var routePanel: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("\(day.day)曜日・\(day.kind)").font(.headline)
            Text(day.area).font(.subheadline).foregroundStyle(.secondary)
            if isEditing {
                Toggle("通過点として打つ", isOn: $passagePoint)
                Text("地図を順にタップ").font(.footnote)
            } else {
                HStack {
                    Button(saved.points.isEmpty ? "通る道を描く" : "保存した線を編集") {
                        tracker.stop()
                        passagePoint = false
                        draft = saved.points
                    }
                    if !saved.points.isEmpty {
                        Button("線を削除", role: .destructive) { confirmRemoval = true }
                    }
                }
            }
            routeMap
            if isEditing {
                HStack {
                    Button("1点戻す") { if draft?.isEmpty == false { draft?.removeLast() } }
                        .disabled(draft?.isEmpty != false)
                    Spacer()
                    Button("取消") { draft = nil; fitRoute() }
                    Button("保存") { saveDrawing() }
                        .buttonStyle(.borderedProminent)
                        .disabled((draft?.count ?? 0) < 2)
                }
            } else {
                HStack {
                    Button(tracker.isTracking ? "GPS追従を停止" : "GPS追従を開始") {
                        if tracker.isTracking { tracker.stop() } else { tracker.start() }
                    }
                    .buttonStyle(.borderedProminent)
                    Button("ルート全体") {
                        tracker.stop()
                        fitRoute()
                    }
                    .buttonStyle(.bordered)
                }
            }
            if let fix = tracker.fix {
                Text("推定精度 ±\(Int(fix.horizontalAccuracy.rounded(.up))) m ／ \(fix.timestamp.formatted(date: .omitted, time: .standard))")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            if let message = tracker.message {
                Text(message).font(.footnote).foregroundStyle(.secondary)
            }
        }
        .padding()
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
    }

    private var routeMap: some View {
        MapReader { proxy in
            Map(position: $camera, interactionModes: [.pan, .zoom]) {
                if line.count >= 2 {
                    MapPolyline(coordinates: line.map(\.coordinate))
                        .stroke(day.tint, lineWidth: 5)
                }
                ForEach(Array(recoveryStops.enumerated()), id: \.element.id) { index, stop in
                    Annotation(stop.name, coordinate: stop.position.coordinate) {
                        Text(saved.checked.contains(stop.id) ? "✓" : "\(index + 1)")
                            .font(.footnote.bold())
                            .frame(width: 30, height: 30)
                            .foregroundStyle(.white)
                            .background(day.tint, in: Circle())
                    }
                }
                if drawing == nil {
                    Marker("出発・帰着", coordinate: catalog.depot.position.coordinate)
                }
                if let last = draft?.last, !last.isCollectionStop {
                    Annotation("通過点", coordinate: last.position.coordinate) {
                        Circle().fill(day.tint).frame(width: 12, height: 12)
                    }
                }
                if let fix = tracker.fix {
                    MapCircle(center: fix.coordinate, radius: fix.horizontalAccuracy)
                        .foregroundStyle(.blue.opacity(0.16))
                    Annotation("現在地", coordinate: fix.coordinate) {
                        Circle().fill(.blue).frame(width: 16, height: 16)
                            .overlay(Circle().strokeBorder(.white, lineWidth: 2))
                    }
                }
            }
            .simultaneousGesture(SpatialTapGesture().onEnded { tap in
                guard isEditing, let coordinate = proxy.convert(tap.location, from: .local) else { return }
                let point = Position(coordinate)
                if draft?.last?.position != point {
                    draft?.append(DrawnPoint(position: point, isCollectionStop: !passagePoint))
                }
            })
        }
        .frame(height: 290)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .accessibilityLabel("登録ルートの地図")
    }

    private var checklist: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("回収一覧").font(.headline)
                Spacer()
                Text("\(completed) / \(recoveryStops.count)　\(progress)%").monospacedDigit()
            }
            if recoveryStops.isEmpty { Text("回収地点がありません。").foregroundStyle(.secondary) }
            ForEach(Array(recoveryStops.enumerated()), id: \.element.id) { index, stop in
                Button {
                    store.update(day.id) {
                        if $0.checked.contains(stop.id) { $0.checked.remove(stop.id) }
                        else { $0.checked.insert(stop.id) }
                    }
                } label: {
                    HStack {
                        Text("\(index + 1). \(stop.name)").multilineTextAlignment(.leading)
                        Spacer()
                        Image(systemName: saved.checked.contains(stop.id) ? "checkmark.circle.fill" : "circle")
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .disabled(isEditing)
                .accessibilityValue(saved.checked.contains(stop.id) ? "回収済み" : "未回収")
            }
            if !isEditing && completed > 0 {
                Button("進捗をリセット") { confirmReset = true }.font(.footnote)
            }
            if store.saveError { Text("保存できませんでした。").font(.footnote) }
        }
        .padding()
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 14))
    }

    private func selectDay(_ candidate: CollectionDay) {
        tracker.stop()
        draft = nil
        day = candidate
        fitRoute()
    }

    private func saveDrawing() {
        guard let draft, draft.count >= 2 else { return }
        let kept = Set(draft.map { $0.id.uuidString })
        store.update(day.id) { savedDay in
            for point in savedDay.points where !kept.contains(point.id.uuidString) {
                savedDay.checked.remove(point.id.uuidString)
            }
            savedDay.points = draft
        }
        if !store.saveError {
            self.draft = nil
            fitRoute()
        }
    }

    private func fitRoute() {
        let points = line.map(\.coordinate)
        guard let first = points.first else { return }
        let minLatitude = points.map(\.latitude).min() ?? first.latitude
        let maxLatitude = points.map(\.latitude).max() ?? first.latitude
        let minLongitude = points.map(\.longitude).min() ?? first.longitude
        let maxLongitude = points.map(\.longitude).max() ?? first.longitude
        let center = CLLocationCoordinate2D(
            latitude: (minLatitude + maxLatitude) / 2,
            longitude: (minLongitude + maxLongitude) / 2
        )
        camera = .region(MKCoordinateRegion(
            center: center,
            span: MKCoordinateSpan(
                latitudeDelta: max(0.005, (maxLatitude - minLatitude) * 1.35),
                longitudeDelta: max(0.006, (maxLongitude - minLongitude) * 1.35)
            )
        ))
    }
}

private struct GuidanceKey: Equatable, Hashable {
    let day: String
    let destination: GuidanceDestination

    func hash(into hasher: inout Hasher) {
        hasher.combine(day)
        hasher.combine(destination.id)
        hasher.combine(destination.position.latitude)
        hasher.combine(destination.position.longitude)
    }
}
