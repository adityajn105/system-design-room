import Foundation
import FoundationModels

@main struct Interview {
    static func main() async {
        if #available(macOS 26.0, *) {
            let model = SystemLanguageModel.default
            guard model.isAvailable else { print("Unavailable: \(model.availability)"); exit(2) }
            if CommandLine.arguments.contains("--check") { print("available"); return }
            let data = FileHandle.standardInput.readDataToEndOfFile()
            guard let obj = try? JSONDecoder().decode([String:String].self,from:data),
                  let context = obj["system"], let prompt = obj["prompt"] else { exit(3) }
            do {
                let session = LanguageModelSession(model:model, instructions:context)
                let result = try await session.respond(to:prompt, options:GenerationOptions(temperature:0.45,maximumResponseTokens:obj["mode"]=="review" ? 1850 : (obj["mode"]=="discussion" ? 680 : 240)))
                print(result.content)
            } catch { print("Generation failed: \(error)"); exit(4) }
        } else { exit(2) }
    }
}
