#if CARPLAY_ENABLED && canImport(CarPlay)
import CarPlay
import MediaPlayer

// CarPlay audio scaffold. OFF by default: the whole file compiles only when the build setting
// SWIFT_ACTIVE_COMPILATION_CONDITIONS contains CARPLAY_ENABLED. Turn it on only after Apple grants the entitlement
// (see docs/CARPLAY.md), otherwise signing fails. Nothing here is built into a normal build.
//
// Design: one tab-less template, the system Now Playing screen. The stream is a single live station, so the car only needs play, stop and the
// artwork that AudioPlayerManager already publishes through MPNowPlayingInfoCenter and MPRemoteCommandCenter.

final class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
    private var controller: CPInterfaceController?

    func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
        controller = interfaceController
        let now = CPNowPlayingTemplate.shared
        interfaceController.setRootTemplate(now, animated: false, completion: nil)
        Task { @MainActor in
            // Same switch as the phone: stay off if an admin turned the feature off.
            guard AppConfigManager.shared.config.feature("carPlay") else { return }
            if !AudioPlayerManager.shared.isPlaying { AudioPlayerManager.shared.play() }
        }
    }

    func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnectInterfaceController interfaceController: CPInterfaceController) {
        controller = nil
    }
}
#endif
