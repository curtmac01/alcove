// Compile alongside Alcove/Garmin.swift with swiftc -D DEBUG -parse-as-library.
import Foundation

@main
struct GarminParserTests {
    @MainActor static func main() throws {
        let token = "synthetic-test.only_1234.abc=="
        for body in [token + "\r\n", "Bearer " + token, "\"\(token)\"",
                     "{\"access_token\":\"\(token)\"}", "{\"accessToken\":\"\(token)\"}",
                     "{\"token\":\"\(token)\"}", "{\"data\":{\"accessToken\":\"\(token)\"}}"] {
            let parsed = try Garmin.bearerToken(Data(body.utf8))
            precondition(parsed == token)
        }
        for body in ["", "null", "{}", "Unauthorized", "<html>bad response</html>",
                     "{\"error\":\"failed\",\"token\":\"\(token)\"}", token + "\r\nX: bad", "[\"\(token)\"]"] {
            precondition((try? Garmin.bearerToken(Data(body.utf8))) == nil)
        }
        print("Garmin token parser checks passed")
    }
}
