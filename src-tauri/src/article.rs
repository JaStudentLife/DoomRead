use scraper::{ElementRef, Html, Selector};
use serde::Serialize;
use std::time::Duration;
use url::Url;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArticleBlock {
    #[serde(rename = "type")]
    pub block_type: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractedArticle {
    pub title: String,
    pub author: String,
    pub site_name: String,
    pub excerpt: String,
    pub blocks: Vec<ArticleBlock>,
    pub source_url: String,
}

fn clean_whitespace(raw: &str) -> String {
    raw.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn is_inside_excluded_ancestor(el: ElementRef<'_>) -> bool {
    for ancestor in el.ancestors() {
        if let Some(elem) = ancestor.value().as_element() {
            let tag = elem.name();
            if matches!(
                tag,
                "nav" | "header" | "footer" | "aside" | "form" | "script" | "style" | "noscript" | "svg"
            ) {
                return true;
            }
            if let Some(cls) = elem.attr("class") {
                let lower = cls.to_lowercase();
                if lower.contains("nav")
                    || lower.contains("footer")
                    || lower.contains("sidebar")
                    || lower.contains("comment")
                    || lower.contains("cookie")
                    || lower.contains("newsletter")
                    || lower.contains("related")
                {
                    return true;
                }
            }
        }
    }
    false
}

fn has_block_container_parent(el: ElementRef<'_>) -> bool {
    let mut first = true;
    for ancestor in el.ancestors() {
        if first {
            first = false;
            continue;
        }
        if let Some(elem) = ancestor.value().as_element() {
            if matches!(elem.name(), "blockquote" | "li") {
                return true;
            }
        }
    }
    false
}

fn first_meta_content(doc: &Html, selectors: &[&str]) -> Option<String> {
    for sel_str in selectors {
        if let Ok(sel) = Selector::parse(sel_str) {
            if let Some(node) = doc.select(&sel).next() {
                if let Some(content) = node.value().attr("content") {
                    let cleaned = clean_whitespace(content);
                    if !cleaned.is_empty() {
                        return Some(cleaned);
                    }
                }
            }
        }
    }
    None
}

fn first_text_content(doc: &Html, selectors: &[&str]) -> Option<String> {
    for sel_str in selectors {
        if let Ok(sel) = Selector::parse(sel_str) {
            for node in doc.select(&sel) {
                if is_inside_excluded_ancestor(node) {
                    continue;
                }
                let txt = clean_whitespace(&node.text().collect::<String>());
                if !txt.is_empty() {
                    return Some(txt);
                }
            }
        }
    }
    None
}

pub async fn fetch_and_extract(raw_url: &str) -> Result<ExtractedArticle, String> {
    let parsed_url = Url::parse(raw_url.trim())
        .map_err(|_| "Enter a valid http:// or https:// article URL.".to_string())?;

    if parsed_url.scheme() != "http" && parsed_url.scheme() != "https" {
        return Err("Only http:// and https:// URLs are supported.".to_string());
    }

    let host = parsed_url
        .host_str()
        .unwrap_or("Web Article")
        .trim_start_matches("www.")
        .to_string();

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36")
        .timeout(Duration::from_secs(16))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let resp = client
        .get(parsed_url.as_str())
        .header(
            "Accept",
            "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        )
        .send()
        .await
        .map_err(|e| format!("Unable to reach article URL ({e}). You can also paste the text directly."))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Site returned HTTP {}. Try copying and pasting the article text in Paste Text.",
            resp.status().as_u16()
        ));
    }

    let html_str = resp
        .text()
        .await
        .map_err(|e| format!("Failed reading response body: {e}"))?;

    let doc = Html::parse_document(&html_str);

    let title = first_meta_content(
        &doc,
        &[
            r#"meta[property="og:title"]"#,
            r#"meta[name="twitter:title"]"#,
        ],
    )
    .or_else(|| first_text_content(&doc, &["article h1", "main h1", "h1", "title"]))
    .unwrap_or_else(|| host.clone());

    let site_name = first_meta_content(&doc, &[r#"meta[property="og:site_name"]"#])
        .unwrap_or_else(|| host.clone());

    let author = first_meta_content(
        &doc,
        &[
            r#"meta[name="author"]"#,
            r#"meta[property="article:author"]"#,
        ],
    )
    .or_else(|| first_text_content(&doc, &[r#"[rel="author"]"#, ".byline", ".author"]))
    .unwrap_or_else(|| site_name.clone());

    let excerpt = first_meta_content(
        &doc,
        &[
            r#"meta[property="og:description"]"#,
            r#"meta[name="description"]"#,
        ],
    )
    .unwrap_or_default();

    // Score candidate main containers by prose paragraph length
    let candidate_selectors = [
        "article",
        "[role=\"main\"]",
        "main",
        ".post-content",
        ".article-content",
        ".article-body",
        ".entry-content",
        "#content",
        "body",
    ];

    let p_sel = Selector::parse("p").unwrap();
    let block_sel = Selector::parse("h1, h2, h3, h4, p, blockquote, li").unwrap();

    let mut best_root: Option<ElementRef<'_>> = None;
    let mut best_score: usize = 0;

    for cand_str in candidate_selectors {
        if let Ok(sel) = Selector::parse(cand_str) {
            for root in doc.select(&sel) {
                let prose_chars: usize = root
                    .select(&p_sel)
                    .filter(|p| !is_inside_excluded_ancestor(*p))
                    .map(|p| clean_whitespace(&p.text().collect::<String>()).len())
                    .filter(|len| *len >= 40)
                    .sum();

                if prose_chars > best_score {
                    best_score = prose_chars;
                    best_root = Some(root);
                }
            }
            if best_score >= 450 {
                break;
            }
        }
    }

    let mut blocks: Vec<ArticleBlock> = Vec::new();

    if let Some(root) = best_root {
        for node in root.select(&block_sel) {
            if is_inside_excluded_ancestor(node) {
                continue;
            }
            let tag = node.value().name();
            if tag == "p" && has_block_container_parent(node) {
                continue;
            }

            let text = clean_whitespace(&node.text().collect::<String>());
            if text.is_empty() {
                continue;
            }

            if tag.starts_with('h') {
                if text.len() >= 3 && text != title {
                    blocks.push(ArticleBlock {
                        block_type: "heading".to_string(),
                        text,
                    });
                }
            } else if tag == "blockquote" {
                if text.len() >= 16 {
                    blocks.push(ArticleBlock {
                        block_type: "quote".to_string(),
                        text,
                    });
                }
            } else if text.len() >= 25 {
                blocks.push(ArticleBlock {
                    block_type: "paragraph".to_string(),
                    text,
                });
            }
        }
    }

    let total_chars: usize = blocks.iter().map(|b| b.text.len()).sum();
    if blocks.is_empty() || total_chars < 100 {
        return Err(
            "This page did not expose static readable prose (it may require login or client-side rendering). Copy the text and use Paste Text instead."
                .to_string(),
        );
    }

    Ok(ExtractedArticle {
        title,
        author,
        site_name,
        excerpt,
        blocks,
        source_url: parsed_url.to_string(),
    })
}
