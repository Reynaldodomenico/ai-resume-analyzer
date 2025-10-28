import { useState, useEffect } from "react";
import constants, { buildPresenceChecklist, METRIC_CONFIG } from "../constants";
import * as pdfjsLib from "pdfjs-dist";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.min?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

function App() {
  const [aiReady, setAiReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState(null);
  const [_pdfText, setPdfText] = useState("");
  const [presenceChecklist, setPresenceChecklist] = useState([]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (window.puter && window.puter.ai) {
        setAiReady(true);
        clearInterval(interval);
      }
    }, 300);
    return () => clearInterval(interval);
  }, []);

  const extractTextFromPDF = async (file) => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const texts = await Promise.all(
      Array.from({ length: pdf.numPages }, (_, i) => i + 1).map(async (pageNum) => {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        return textContent.items.map((item) => item.str).join(" ");
      })
    );
    return texts.join("\n").trim();
  };

  const parseJSONResponse = (responseText) => {
    try {
      const firstBrace = responseText.indexOf("{");
      const lastBrace = responseText.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1) {
        const jsonString = responseText.slice(firstBrace, lastBrace + 1);
        return JSON.parse(jsonString);
      }
    } catch (error) {
      console.error("Error parsing JSON response:", error);
    }
    return null;
  };

  const analyzeResume = async (text) => {
    const prompt = constants.ANALYZE_RESUME_PROMPT.replace("{{DOCUMENT_TEXT}}", text);
    const response = await window.puter.ai.chat(
      [
        { role: "system", content: "You are an expert resume reviewer..." },
        { role: "user", content: prompt },
      ],
      {
        model: "gpt-4o",
      }
    );

    const result = parseJSONResponse(
      typeof response === "string" ? response : response.message?.content || ""
    );
    if (!result) throw new Error("Unable to parse AI response.");
    if (result.error) throw new Error(result.error);
    return result;
  };

  const handleFileUpload = async (event) => {
    setError(null);
    const file = event.target.files[0];
    if (!file || file.type !== "application/pdf") {
      setError("Please upload a valid PDF file.");
      return;
    }

    setUploadedFile(file);
    setAnalysis(null);
    setLoading(true);
    setPdfText("");
    setPresenceChecklist([]);

    try {
      const text = await extractTextFromPDF(file);
      setPdfText(text);
      setPresenceChecklist(buildPresenceChecklist(text));
      const analysisResult = await analyzeResume(text);
      setAnalysis(analysisResult);
    } catch (err) {
      console.error("Error during analysis:", err);
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setUploadedFile(null);
    setAnalysis(null);
    setError(null);
    setPdfText("");
    setPresenceChecklist([]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-100 p-6 flex items-center justify-center font-sans">
      <div className="w-full max-w-4xl bg-white/70 backdrop-blur-xl border border-white/30 rounded-3xl shadow-2xl p-8 transition-all duration-300 hover:shadow-indigo-100">
        <h1 className="text-4xl font-extrabold text-center text-indigo-700 mb-3 tracking-tight">
          AI Resume Analyzer
        </h1>
        <p className="text-center text-gray-600 mb-8">
          Upload your resume in PDF format to receive instant AI-powered feedback.
        </p>

        {/* Upload Section */}
        {!uploadedFile && (
          <div className="text-center border-2 border-dashed border-indigo-300 rounded-2xl p-10 bg-white/50 hover:bg-white/80 transition-all duration-300">
            <input
              type="file"
              accept="application/pdf"
              onChange={handleFileUpload}
              disabled={!aiReady || loading}
              className="hidden"
              id="file-upload"
            />
            <label
              htmlFor="file-upload"
              className={`inline-block px-8 py-4 bg-indigo-600 text-white rounded-xl font-semibold text-lg shadow-md transition-all duration-300 ${
                !aiReady || loading
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:bg-indigo-700 hover:scale-105"
              }`}
            >
              {!aiReady ? "Initializing AI Engine..." : loading ? "Analyzing..." : "Upload PDF"}
            </label>
            {loading && (
              <p className="mt-4 text-gray-500 animate-pulse">Processing your resume...</p>
            )}
            {error && <p className="mt-4 text-red-500 font-medium">{error}</p>}
          </div>
        )}

        {/* Results Section */}
        {uploadedFile && analysis && (
          <div className="space-y-8 mt-6 animate-fade-in">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl font-semibold text-indigo-700">
                Analysis Results for{" "}
                <span className="text-indigo-500 font-bold">{uploadedFile.name}</span>
              </h2>
              <button
                onClick={reset}
                className="px-4 py-2 bg-gray-100 rounded-lg hover:bg-gray-200 transition"
              >
                Reset
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {METRIC_CONFIG.map((metric) => (
                <div
                  key={metric.key}
                  className="p-4 rounded-xl shadow-sm bg-white border border-gray-100 hover:shadow-md hover:border-indigo-100 transition-all duration-300"
                >
                  <div className="flex justify-between mb-2">
                    <span className="font-semibold text-gray-800">
                      {metric.icon} {metric.label}
                    </span>
                    <span className="font-mono text-indigo-700">
                      {analysis.performanceMetrics?.[metric.key] ?? 0}/10
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-2 rounded-full bg-gradient-to-r ${metric.colorClass}`}
                      style={{
                        width: `${(analysis.performanceMetrics?.[metric.key] ?? 0) * 10}%`,
                        transition: "width 0.8s ease",
                      }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>

            {/* Analysis Sections */}
            <div className="space-y-6 text-gray-700">
              {[
                { title: "Strengths 💪", data: analysis.strengths },
                { title: "Areas for Improvement 🛠️", data: analysis.improvements },
                { title: "ATS Checklist 🤖", data: analysis.atsChecklist },
                { title: "Pro Tips 💼", data: analysis.proTips },
              ].map((section, i) => (
                <div key={i}>
                  <h3 className="text-xl font-semibold mb-2 text-indigo-700">{section.title}</h3>
                  <ul className="list-disc list-inside space-y-1">
                    {section.data?.map((item, j) => (
                      <li key={j}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}

              <div>
                <h3 className="text-xl font-semibold mb-2 text-indigo-700">Presence Checklist 📋</h3>
                <ul className="space-y-1">
                  {presenceChecklist.map((item, index) => (
                    <li key={index} className="flex items-center gap-2">
                      <span>{item.present ? "✅" : "❌"}</span> {item.label}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-xl font-semibold mb-2 text-indigo-700">Summary 🧾</h3>
                <p className="text-gray-800 italic">{analysis.summary}</p>
                <p className="mt-2 font-semibold text-indigo-600 text-lg">
                  Overall Score: {analysis.overallScore}
                </p>
              </div>
            </div>
          </div>
        )}

        {loading && <p className="mt-6 text-center text-gray-500">Analyzing your resume...</p>}
        {error && <p className="mt-6 text-center text-red-500">{error}</p>}
      </div>
    </div>
  );
}

export default App;
