import Foundation

// MARK: - Schedule

struct ScheduleItem: Identifiable {
    let id = UUID()
    let time: String
    let showName: String
    let host: String
    var isLive: Bool = false
}

enum ShowCategory: String, CaseIterable {
    // Rainbow order from the Dec 13 brand ruling.
    case news        = "News"
    case talk        = "Talk"
    case music       = "Music"
    case interview   = "Interview"
    case podcast     = "Podcast"
}
