// 全局变量
let pdfDoc = null;
let currentView = 'pdf'; // 'pdf' 或 'text'
let selectedText = '';
let selectedTextElement = null;
let annotations = [];
let currentHighlightColor = '#FFF3CD'; // 默认改为明亮的黄色
let currentNodeLevel = 1;
let selectedPDFTextInfo = null;

// DOM元素
const pdfUpload = document.getElementById('pdf-upload');
const fileName = document.getElementById('file-name');
const pdfViewBtn = document.getElementById('pdf-view-btn');
const textViewBtn = document.getElementById('text-view-btn');
const pdfContainer = document.getElementById('pdf-container');
const textContainer = document.getElementById('text-container');
const extractedText = document.getElementById('extracted-text');
const toolbar = document.getElementById('toolbar');
const highlightColorBtns = document.querySelectorAll('.highlight-color-btn');
const nodeLevelSelect = document.getElementById('node-level-select');
const addNodeBtn = document.getElementById('add-node-btn');
const undoHighlightBtn = document.getElementById('undo-highlight-btn');
const mindmapContainer = document.getElementById('mindmap-container');
const exportImageBtn = document.getElementById('export-image-btn');
const exportTextBtn = document.getElementById('export-text-btn');
const annotationPopup = document.getElementById('annotation-popup');
const annotationInput = document.getElementById('annotation-input');
const cancelAnnotation = document.getElementById('cancel-annotation');
const saveAnnotation = document.getElementById('save-annotation');
const editNodePopup = document.getElementById('edit-node-popup');
const editNodeTitle = document.getElementById('edit-node-title');
const editNodeLevel = document.getElementById('edit-node-level');
const cancelEditNode = document.getElementById('cancel-edit-node');
const saveEditNode = document.getElementById('save-edit-node');

// 全局变量存储高亮元素信息
let highlightedElements = [];

// 初始化PDF.js
const pdfjsLib = window['pdfjs-dist/build/pdf'];
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js';

// 事件监听
pdfUpload.addEventListener('change', handleFileUpload);
pdfViewBtn.addEventListener('click', () => switchView('pdf'));
textViewBtn.addEventListener('click', () => switchView('text'));

// 高亮颜色选择
highlightColorBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        highlightColorBtns.forEach(b => b.classList.remove('ring-2', 'ring-primary'));
        btn.classList.add('ring-2', 'ring-primary');
        currentHighlightColor = btn.dataset.color;
        
        // 选中文本后立即应用高亮
        if (selectedTextElement) {
            applyHighlightToElement(selectedTextElement, currentHighlightColor, selectedText);
        }
    });
});

// 撤销高亮按钮事件
undoHighlightBtn.addEventListener('click', undoHighlight);

// 思维导图导出按钮事件
exportImageBtn.addEventListener('click', exportMindmapAsImage);
exportTextBtn.addEventListener('click', exportMindmapAsText);

// 节点级别选择
nodeLevelSelect.addEventListener('change', (e) => {
    currentNodeLevel = parseInt(e.target.value);
});

// 添加节点按钮
addNodeBtn.addEventListener('click', () => {
    if (selectedText) {
        showAnnotationPopup();
    }
});

// 取消注释
cancelAnnotation.addEventListener('click', () => {
    hideAnnotationPopup();
});

// 保存注释
saveAnnotation.addEventListener('click', saveAnnotationData);

// 取消编辑节点
cancelEditNode.addEventListener('click', () => {
    hideEditNodePopup();
});

// 保存编辑节点
saveEditNode.addEventListener('click', saveEditedNode);

// 处理文件上传
function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    fileName.textContent = file.name;
    
    const fileReader = new FileReader();
    fileReader.onload = function() {
        const typedArray = new Uint8Array(this.result);
        renderPDF(typedArray);
    };
    fileReader.readAsArrayBuffer(file);
}

// 渲染PDF
function renderPDF(data) {
    pdfjsLib.getDocument(data).promise.then(function(pdf) {
        pdfDoc = pdf;
        
        // 清空PDF容器
        pdfContainer.innerHTML = '';
        
        // 渲染第一页
        renderPage(1);
        
        // 提取文本
        extractTextFromPDF();
        
        // 切换到PDF视图
        switchView('pdf');
    }).catch(function(error) {
        console.error('加载PDF失败:', error);
        pdfContainer.innerHTML = `
            <div class="flex items-center justify-center h-full text-red-500">
                <p>加载PDF文件失败，请检查文件是否损坏。</p>
            </div>
        `;
    });
}

// 渲染指定页面
function renderPage(num) {
    pdfDoc.getPage(num).then(function(page) {
        const viewport = page.getViewport({scale: 1.5});
        
        // 创建画布
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        canvas.className = 'mb-4 mx-auto shadow-sm';
        
        // 添加画布到容器
        pdfContainer.appendChild(canvas);
        
        // 渲染页面内容
        const renderContext = {
            canvasContext: context,
            viewport: viewport
        };
        
        const renderTask = page.render(renderContext);
        renderTask.promise.then(function() {
            // 添加文本选择功能
            setupTextSelection(page, canvas, viewport);
        });
        
        // 如果有更多页面，继续渲染
        if (num < pdfDoc.numPages) {
            renderPage(num + 1);
        }
    });
}

// 设置文本选择功能
function setupTextSelection(page, canvas, viewport) {
    canvas.addEventListener('mouseup', function(event) {
        const selection = window.getSelection();
        if (selection.toString().trim()) {
            selectedText = selection.toString().trim();
            showToolbar(event.clientY);
        }
    });
}

// 从PDF提取文本
function extractTextFromPDF() {
    let fullText = '';
    const promises = [];
    
    for (let i = 1; i <= pdfDoc.numPages; i++) {
        promises.push(
            pdfDoc.getPage(i).then(function(page) {
                return page.getTextContent().then(function(textContent) {
                    let pageText = '';
                    textContent.items.forEach(function(item) {
                        // 添加换行符以提升可读性
                        if (item.str.trim()) {
                            pageText += item.str + '\n';
                        }
                    });
                    return pageText;
                });
            })
        );
    }
    
    Promise.all(promises).then(function(pageTexts) {
        pageTexts.forEach(function(text, index) {
            fullText += `<div class="page mb-8 pb-8 border-b border-gray-200">
                            <h3 class="text-lg font-bold mb-4 text-gray-700">第 ${index + 1} 页</h3>
                            <div class="text-content">${formatExtractedText(text)}</div>
                        </div>`;
        });
        
        extractedText.innerHTML = fullText;
        setupTextContentSelection();
        
        console.log('文本提取完成，共提取', pageTexts.length, '页内容');
    }).catch(function(error) {
        console.error('提取文本失败:', error);
        extractedText.innerHTML = `<div class="text-red-500">提取文本失败，请重试。</div>`;
    });
}

// 保存PDF文本信息用于跳转
function savePDFTextInfo(element, text, color) {
    selectedPDFTextInfo = {
        element: element,
        text: text,
        color: color
    };
}

// 格式化提取的文本 - 提升可读性
function formatExtractedText(text) {
    // 1. 移除所有PDF格式中的分隔符和多余的空白字符
    let cleanText = text.replace(/[\r\n\t]+/g, ' '); // 将所有换行符和制表符替换为空格
    cleanText = cleanText.replace(/\s+/g, ' '); // 将多个空格替换为单个空格
    
    // 2. 根据标点符号添加适当的换行符来分割内容
    // 在句号、问号、感叹号后添加换行（通常是句子结束）
    let formattedText = cleanText.replace(/([。.!?])\s+/g, '$1\n');
    
    // 3. 在某些特定符号后也添加换行（如分号、冒号等）
    formattedText = formattedText.replace(/([;:])\s+/g, '$1\n');
    
    // 4. 分割成行并处理每个段落
    const paragraphs = formattedText.split('\n')
        .filter(line => line.trim().length > 0)
        .map(line => line.trim());
    
    // 5. 合并短行以避免过多的换行
    const mergedParagraphs = [];
    let currentParagraph = '';
    
    paragraphs.forEach(line => {
        if (currentParagraph.length > 0 && currentParagraph.length + line.length < 150) {
            // 如果当前段落较短且添加新行会超过150字符，则合并
            currentParagraph += ' ' + line;
        } else {
            if (currentParagraph.length > 0) {
                mergedParagraphs.push(currentParagraph);
            }
            currentParagraph = line;
        }
    });
    
    if (currentParagraph.length > 0) {
        mergedParagraphs.push(currentParagraph);
    }
    
    // 6. 将处理后的段落转换为HTML格式
    return mergedParagraphs.map(para => `<p class="mb-4 text-gray-800">${para}</p>`).join('');
}

// 应用高亮到元素
function applyHighlightToElement(element, color, text) {
    if (color === '#FFFFFF') {
        // 清除高亮
        element.style.backgroundColor = '';
        element.classList.remove('highlight', 'highlight-active');
        
        // 从高亮元素记录中移除
        highlightedElements = highlightedElements.filter(el => el.element !== element);
    } else {
        // 应用新的高亮颜色
        element.style.backgroundColor = color;
        element.classList.add('highlight');
        element.classList.remove('highlight-active');
        
        // 添加闪烁效果，表示高亮已应用
        element.classList.add('flash-highlight');
        setTimeout(() => {
            element.classList.remove('flash-highlight');
        }, 300);
        
        // 更新高亮元素记录
        const index = highlightedElements.findIndex(el => el.element === element);
        if (index !== -1) {
            highlightedElements[index].color = color;
            highlightedElements[index].text = text;
        } else {
            highlightedElements.push({
                element: element,
                text: text,
                color: color
            });
        }
    }
}

// 设置文本内容选择功能
function setupTextContentSelection() {
    const textContents = document.querySelectorAll('.text-content p');
    
    textContents.forEach(p => {
        p.addEventListener('mouseup', function(event) {
            const selection = window.getSelection();
            const selectedTextContent = selection.toString().trim();
            if (selectedTextContent) {
                // 更新全局变量
                selectedText = selectedTextContent;
                selectedTextElement = this;
                
                // 立即应用当前高亮颜色
                applyHighlightToElement(this, currentHighlightColor, selectedTextContent);
                
                // 保存选中的PDF文本信息，用于双向跳转
                selectedPDFTextInfo = {
                    element: this,
                    text: selectedTextContent,
                    color: currentHighlightColor
                };
                
                showToolbar(event.clientY);
            }
        });
    });
}

// 显示工具栏
function showToolbar(mouseY) {
    toolbar.style.opacity = '1';
    toolbar.style.pointerEvents = 'auto';
    
    // 如果指定了鼠标位置，则调整工具栏位置
    if (mouseY) {
        const toolbarHeight = toolbar.offsetHeight;
        const windowHeight = window.innerHeight;
        const yPosition = mouseY > windowHeight / 2 ? mouseY - toolbarHeight - 20 : mouseY + 20;
        toolbar.style.top = `${Math.max(60, Math.min(yPosition, windowHeight - toolbarHeight - 20))}px`;
    }
    
    // 应用高亮颜色到选中的文本（如果在文本视图中）
    if (currentView === 'text' && selectedTextElement) {
        // 保存选中的PDF文本信息，用于双向跳转
        selectedPDFTextInfo = {
            element: selectedTextElement,
            text: selectedText,
            color: currentHighlightColor
        };
    }
}

// 切换视图
function switchView(view) {
    if (view === 'pdf') {
        pdfContainer.classList.remove('hidden');
        textContainer.classList.add('hidden');
        pdfViewBtn.classList.add('bg-white', 'shadow-sm', 'text-primary');
        pdfViewBtn.classList.remove('text-gray-600', 'hover:bg-gray-200');
        textViewBtn.classList.remove('bg-white', 'shadow-sm', 'text-primary');
        textViewBtn.classList.add('text-gray-600', 'hover:bg-gray-200');
        currentView = 'pdf';
    } else {
        pdfContainer.classList.add('hidden');
        textContainer.classList.remove('hidden');
        pdfViewBtn.classList.remove('bg-white', 'shadow-sm', 'text-primary');
        pdfViewBtn.classList.add('text-gray-600', 'hover:bg-gray-200');
        textViewBtn.classList.add('bg-white', 'shadow-sm', 'text-primary');
        textViewBtn.classList.remove('text-gray-600', 'hover:bg-gray-200');
        currentView = 'text';
    }
    
    // 确保工具栏始终显示
    showToolbar();
}

// 确保在文本选择时保存信息
function saveSelectionInfo(element, text) {
    selectedTextElement = element;
    selectedText = text;
    selectedPDFTextInfo = {
        element: element,
        text: text,
        color: currentHighlightColor
    };
}

// 导出思维导图为图片
function exportMindmapAsImage() {
    if (annotations.length === 0) {
        alert('思维导图为空，无法导出');
        return;
    }
    
    // 创建一个临时容器，复制思维导图内容
    const tempContainer = document.createElement('div');
    tempContainer.className = 'mindmap-container p-4';
    tempContainer.style.maxHeight = 'none';
    tempContainer.style.backgroundColor = '#ffffff';
    
    // 复制所有节点
    const nodes = mindmapContainer.querySelectorAll('.mindmap-node');
    nodes.forEach(node => {
        tempContainer.appendChild(node.cloneNode(true));
    });
    
    // 将临时容器添加到页面
    document.body.appendChild(tempContainer);
    
    // 使用html2canvas捕获图像
    html2canvas(tempContainer, {
        backgroundColor: '#ffffff',
        scale: 2 // 提高图像质量
    }).then(canvas => {
        // 移除临时容器
        document.body.removeChild(tempContainer);
        
        // 创建下载链接
        const link = document.createElement('a');
        link.download = '思维导图_' + new Date().toISOString().slice(0,10) + '.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
    }).catch(err => {
        console.error('导出图像失败:', err);
        alert('导出图像失败，请重试');
        document.body.removeChild(tempContainer);
    });
}

// 导出思维导图为文本文档
function exportMindmapAsText() {
    if (annotations.length === 0) {
        alert('思维导图为空，无法导出');
        return;
    }
    
    let textContent = '思维导图\n' + '='.repeat(80) + '\n';
    
    // 按级别排序注释
    const sortedAnnotations = [...annotations].sort((a, b) => a.level - b.level);
    
    // 添加节点
    sortedAnnotations.forEach((annotation, index) => {
        const indent = '  '.repeat(annotation.level - 1);
        const levelIndicator = '#'.repeat(annotation.level) + ' ';
        
        // 标题（显示完整内容，不截断）
        const title = annotation.annotation || '未命名节点';
        textContent += `\n${indent}${levelIndicator}[${index + 1}] ${title}\n`;
        
        // 正文内容（如果有）
        if (annotation.content) {
            textContent += `${indent}  正文:\n`;
            // 按行分割并添加缩进，确保完整显示
            const contentLines = annotation.content.split('\n');
            contentLines.forEach(line => {
                // 对于长行，可以进行适当的换行处理，但不截断内容
                if (line.length > 70) {
                    let wrappedLine = '';
                    for (let i = 0; i < line.length; i += 70) {
                        const chunk = line.substring(i, i + 70);
                        textContent += `${indent}    ${chunk}\n`;
                    }
                } else {
                    textContent += `${indent}    ${line}\n`;
                }
            });
        } else {
            textContent += `${indent}  正文: 无\n`;
        }
        
        // 显示高亮颜色信息
        if (annotation.color) {
            textContent += `${indent}  高亮颜色: ${annotation.color}\n`;
        }
        
        // 分隔线
        textContent += `${indent}-`.repeat(50) + '\n';
    });
    
    // 添加导出信息
    textContent += '='.repeat(80) + '\n';
    textContent += `导出时间: ${new Date().toLocaleString()}\n`;
    textContent += `节点总数: ${annotations.length}\n`;
    
    // 创建下载链接
    const blob = new Blob([textContent], { type: 'text/plain' });
    const link = document.createElement('a');
    link.download = '思维导图_' + new Date().toISOString().slice(0,10) + '.txt';
    link.href = URL.createObjectURL(blob);
    
    // 使用try-catch确保在所有浏览器中都能正常工作
    try {
        link.click();
    } catch (error) {
        console.warn('自动点击失败，尝试手动点击:', error);
        // 添加到DOM并手动触发点击
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
    
    // 释放URL对象
    setTimeout(() => {
        URL.revokeObjectURL(link.href);
    }, 100);
}

// 隐藏工具栏（仅在需要时调用，默认不隐藏）
function hideToolbar() {
    // 移除高亮活动状态
    if (selectedTextElement) {
        selectedTextElement.classList.remove('highlight-active');
    }
}

// 显示注释弹窗
function showAnnotationPopup() {
    const rect = getSelectedTextPosition();
    
    annotationPopup.style.top = `${rect.bottom + 10}px`;
    annotationPopup.style.left = `${rect.left}px`;
    annotationPopup.classList.remove('hidden');
    annotationInput.focus();
    annotationInput.value = '';
}

// 获取选中文本的位置
function getSelectedTextPosition() {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        return rect;
    }
    return { top: 0, left: 0, bottom: 0 };
}

// 隐藏注释弹窗
function hideAnnotationPopup() {
    annotationPopup.classList.add('hidden');
}

// 保存注释数据
function saveAnnotationData() {
    const annotationText = annotationInput.value.trim();
    
    // 确保有注释文本和选中的元素
    if (annotationText) {
        // 如果selectedPDFTextInfo不存在，尝试从highlightedElements中获取最后一个
        let highlightElement = null;
        if (selectedPDFTextInfo && selectedPDFTextInfo.element) {
            highlightElement = selectedPDFTextInfo.element;
        } else if (highlightedElements.length > 0) {
            highlightElement = highlightedElements[highlightedElements.length - 1].element;
        }
        
        const annotation = {
            id: Date.now(),
            text: selectedText || (highlightedElements.length > 0 ? highlightedElements[highlightedElements.length - 1].text : ''),
            annotation: annotationText,
            color: currentHighlightColor,
            level: currentNodeLevel,
            highlightElement: highlightElement
        };
        
        annotations.push(annotation);
        updateMindmap();
        saveAnnotations(); // 保存到本地存储
        hideAnnotationPopup();
        
        // 为高亮元素添加标记图标
        if (highlightElement) {
            addAnnotationMarker(annotation);
        }
    }
}

// 为高亮元素添加旋钮标记
function addAnnotationMarker(annotation) {
    if (!annotation.highlightElement) return;
    
    // 确保元素有虚线框样式 - 只有被添加注释的文本才会有虚线框
    annotation.highlightElement.classList.add('annotated-text');
    
    // 检查是否已经有旋钮，避免重复添加
    const existingKnob = annotation.highlightElement.querySelector('.annotation-knob');
    if (existingKnob) {
        existingKnob.remove();
    }
    
    // 创建旋钮标记
    const knob = document.createElement('span');
    knob.className = 'annotation-knob pulse';
    knob.style.backgroundColor = annotation.color || '#4f46e5';
    knob.dataset.annotationId = annotation.id;
    knob.title = '点击跳转到思维导图节点';
    knob.innerHTML = '<i class="fa fa-link"></i>';
    
    // 设置旋钮为绝对定位，相对于带注释的文本元素
    annotation.highlightElement.style.position = 'relative';
    
    // 将旋钮添加到带注释的文本元素中
    annotation.highlightElement.appendChild(knob);
    
    // 添加点击事件，跳转到思维导图节点
    knob.addEventListener('click', (e) => {
        e.stopPropagation();
        jumpToMindmapNode(annotation.id);
    });
}

// 跳转到思维导图节点
function jumpToMindmapNode(annotationId) {
    const node = document.querySelector(`.mindmap-node[data-annotation-id="${annotationId}"]`);
    if (node) {
        // 滚动到节点
        node.scrollIntoView({
            behavior: 'smooth',
            block: 'center'
        });
        
        // 突出显示节点
        node.classList.add('ring-2', 'ring-primary');
        
        // 2秒后移除高亮
        setTimeout(() => {
            node.classList.remove('ring-2', 'ring-primary');
        }, 2000);
    }
}

// 撤销高亮
function undoHighlight() {
    if (selectedTextElement && selectedTextElement.classList.contains('highlight')) {
        // 恢复原始状态
        selectedTextElement.style.backgroundColor = '';
        selectedTextElement.classList.remove('highlight', 'highlight-active');
        
        // 从高亮元素记录中移除
        highlightedElements = highlightedElements.filter(el => el.element !== selectedTextElement);
        
        // 清除选中的文本
        selectedText = '';
        selectedTextElement = null;
    }
}

// 更新思维导图
function updateMindmap() {
    if (annotations.length === 0) {
        mindmapContainer.innerHTML = `
            <div class="text-gray-500 text-center py-8">
                <i class="fa fa-info-circle text-2xl mb-2"></i>
                <p>选择文本并添加节点以生成思维导图</p>
            </div>
        `;
        return;
    }
    
    // 清空思维导图容器
    mindmapContainer.innerHTML = '';
    
    // 按级别排序注释
    const sortedAnnotations = [...annotations].sort((a, b) => a.level - b.level);
    
    // 添加节点
    sortedAnnotations.forEach((annotation, index) => {
        // 确保annotation有content字段
        if (!annotation.content) {
            annotation.content = '';
        }
    
        const node = document.createElement('div');
        node.className = `mindmap-node mindmap-node-level-${annotation.level} transition-all duration-200 overflow-hidden`;
        node.dataset.annotationId = annotation.id;
        node.dataset.index = index;
        node.dataset.level = annotation.level;
    
        // 设置节点样式 - 根据级别设置缩进
        const marginLeft = (annotation.level - 1) * 40;
        node.style.marginLeft = `${marginLeft}px`;
    
        // 节点内部HTML结构 - 重构为标题和独立的正文文本框
        node.innerHTML = `
            <div class="mindmap-node-inner bg-white rounded-lg shadow-sm p-3 border border-gray-200 w-full">
                <!-- 节点头部（标题和跳转图标） -->
                <div class="mindmap-node-header flex justify-between items-center mb-2">
                    <h3 class="font-medium text-gray-900 truncate">${annotation.annotation || '未命名节点'}</h3>
                    <button class="jump-to-text-btn text-sm text-primary hover:text-blue-700 p-1.5 rounded-full hover:bg-blue-50 transition-colors flex items-center justify-center" data-annotation-id="${annotation.id}" title="跳转到文本位置">
                        <i class="fa fa-arrow-left"></i>
                    </button>
                </div>
    
                <!-- 节点正文区域 - 双击编辑 -->
                <div class="mindmap-node-content-area border border-gray-200 rounded-md p-2 mb-2 min-h-[60px] bg-gray-50" data-index="${index}">
                    <!-- 只读模式下的内容显示 -->
                    <div class="mindmap-node-content-display ${!annotation.content ? 'placeholder text-gray-400' : 'text-gray-700'} min-h-[52px] leading-relaxed whitespace-pre-wrap">
                        ${annotation.content || '双击添加正文...'}
                    </div>
    
                    <!-- 编辑模式下的文本框和确认按钮（默认隐藏） -->
                    <div class="mindmap-node-edit-container" style="display: none;">
                        <textarea class="mindmap-node-textarea w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none transition-all duration-200" rows="3" data-index="${index}" data-field="content">${annotation.content}</textarea>
                        <div class="flex justify-end mt-2">
                            <button class="mindmap-node-confirm-btn bg-primary text-white px-3 py-1 rounded hover:bg-primary/90 transition-colors text-sm" data-index="${index}">
                                确认
                            </button>
                        </div>
                    </div>
                </div>
    
                <!-- 操作按钮区域 -->
                <div class="mindmap-node-actions flex justify-between text-xs text-gray-500">
                    <button class="level-edit-btn hover:text-primary p-1 transition-colors flex items-center gap-1" data-index="${index}">
                        <i class="fa fa-list-ol"></i> 级别
                    </button>
                    <button class="delete-node-btn hover:text-red-500 p-1 transition-colors flex items-center gap-1" data-index="${index}">
                        <i class="fa fa-trash"></i> 删除
                    </button>
                </div>
            </div>
        `;
    
        // 获取DOM元素引用
        const contentArea = node.querySelector('.mindmap-node-content-area');
        const contentDisplay = node.querySelector('.mindmap-node-content-display');
        const editContainer = node.querySelector('.mindmap-node-edit-container');
        const textarea = node.querySelector('.mindmap-node-textarea');
        const confirmBtn = node.querySelector('.mindmap-node-confirm-btn');
        const jumpBtn = node.querySelector('.jump-to-text-btn');
        const deleteBtn = node.querySelector('.delete-node-btn');
        const levelEditBtn = node.querySelector('.level-edit-btn');
    
        // 1. 双击进入编辑模式
        contentArea.addEventListener('dblclick', (e) => {
            e.stopPropagation();
    
            // 显示编辑容器，隐藏只读显示
            contentDisplay.style.display = 'none';
            editContainer.style.display = 'block';
    
            // 自动调整文本框高度以适应内容
            textarea.style.height = 'auto';
            const maxHeight = 200; // 最大高度限制
            textarea.style.height = Math.min(textarea.scrollHeight, maxHeight) + 'px';
    
            // 聚焦文本框并选中所有内容
            textarea.focus();
            textarea.select();
    
            // 更新节点尺寸
            updateNodeSize(node);
        });
    
        // 2. 确认按钮点击事件 - 编辑完成机制
        confirmBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            saveContentEdit(index, textarea.value, node);
        });
    
        // 3. 键盘事件处理
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                saveContentEdit(index, textarea.value, node);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelContentEdit(node);
            }
        });
    
        // 4. 文本框内容变化时自动调整高度
        textarea.addEventListener('input', () => {
            textarea.style.height = 'auto';
            const maxHeight = 200;
            textarea.style.height = Math.min(textarea.scrollHeight, maxHeight) + 'px';
            updateNodeSize(node);
        });
    
        // 5. 跳转按钮点击事件
        jumpBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const annotationId = e.currentTarget.dataset.annotationId;
            console.log('点击跳转图标，跳转到文本:', annotationId);
            jumpToTextByAnnotationId(annotationId);
        });
    
        // 6. 删除节点按钮事件
        deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(e.currentTarget.dataset.index);
            if (confirm('确定要删除这个节点吗？')) {
                deleteAnnotation(idx);
            }
        });
    
        // 7. 级别编辑按钮事件
        levelEditBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(e.currentTarget.dataset.index);
            showLevelEditMenu(idx, node);
        });
    
        // 添加到容器
        mindmapContainer.appendChild(node);
    
        // 初始化时更新节点尺寸
        updateNodeSize(node);
    });
}

// 保存内容编辑
function saveContentEdit(index, value, node) {
    if (index >= 0 && index < annotations.length) {
        const trimmedValue = value.trim();
        annotations[index].content = trimmedValue;
        saveAnnotations(); // 保存到本地存储
        
        // 更新显示并切换回只读模式
        const contentDisplay = node.querySelector('.mindmap-node-content-display');
        const editContainer = node.querySelector('.mindmap-node-edit-container');
        
        contentDisplay.textContent = trimmedValue || '双击添加正文...';
        contentDisplay.className = `mindmap-node-content-display ${!trimmedValue ? 'placeholder text-gray-400' : 'text-gray-700'}`;
        contentDisplay.style.display = 'block';
        editContainer.style.display = 'none';
        
        // 更新节点尺寸 - 确保正文内容最大化完整显示
        updateNodeSize(node);
        
        // 提供视觉反馈，表示保存成功
        node.classList.add('bg-green-50');
        setTimeout(() => {
            node.classList.remove('bg-green-50');
        }, 300);
    }
}

// 取消内容编辑
function cancelContentEdit(node) {
    const contentDisplay = node.querySelector('.mindmap-node-content-display');
    const editContainer = node.querySelector('.mindmap-node-edit-container');
    
    contentDisplay.style.display = 'block';
    editContainer.style.display = 'none';
    updateNodeSize(node);
}

// 删除注释
function deleteAnnotation(index) {
    if (index >= 0 && index < annotations.length) {
        const annotation = annotations[index];
        
        // 删除对应的注释标记（虚线框和跳转按钮），但保留文本高亮
        
        // 1. 使用annotation.highlightElement引用移除注释标记
        if (annotation.highlightElement && document.body.contains(annotation.highlightElement)) {
            // 只移除注释相关的类，保留高亮类
            annotation.highlightElement.classList.remove('annotated-text');
            
            // 清理position样式，因为这是为注释标记准备的
            annotation.highlightElement.style.position = '';
            annotation.highlightElement.style.padding = '';
            
            // 移除标记图标
            const knobs = annotation.highlightElement.querySelectorAll('.annotation-knob');
            knobs.forEach(knob => knob.remove());
        }
        
        // 2. 通过annotation.id在整个文档中查找并移除相关标记，确保完全清除
        const allKnobs = document.querySelectorAll(`.annotation-knob[data-annotation-id="${annotation.id}"]`);
        allKnobs.forEach(knob => {
            // 获取标记的父元素（带虚线框的元素）
            const parentElement = knob.parentElement;
            
            // 从父元素中移除标记
            knob.remove();
            
            // 只移除父元素的虚线框类，保留高亮相关样式
            if (parentElement) {
                parentElement.classList.remove('annotated-text');
                parentElement.style.position = '';
                parentElement.style.padding = '';
                // 注意：不要移除backgroundColor和highlight类，保留文本高亮
            }
        });
        
        // 从annotations数组中移除
        annotations.splice(index, 1);
        
        // 更新思维导图
        updateMindmap();
        saveAnnotations(); // 保存到本地存储
    }
}

// 显示级别编辑菜单
function showLevelEditMenu(index, node) {
    // 移除之前可能存在的菜单
    const existingMenu = document.querySelector('.level-edit-menu');
    if (existingMenu) {
        existingMenu.remove();
    }
    
    // 创建级别选择菜单
    const menu = document.createElement('div');
    menu.className = 'level-edit-menu absolute bg-white shadow-lg rounded border border-gray-200 p-2 z-10';
    
    // 添加级别选项
    for (let i = 1; i <= 5; i++) {
        const option = document.createElement('div');
        option.className = `level-option px-3 py-1 text-sm cursor-pointer hover:bg-gray-100 ${i === annotations[index].level ? 'bg-primary bg-opacity-10 text-primary' : ''}`;
        option.textContent = `${i}级`;
        option.dataset.level = i;
        
        option.addEventListener('click', () => {
            annotations[index].level = parseInt(option.dataset.level);
            saveAnnotations();
            updateMindmap();
        });
        
        menu.appendChild(option);
    }
    
    // 获取按钮位置并设置菜单位置
    const levelBtn = node.querySelector('.level-edit-btn');
    const btnRect = levelBtn.getBoundingClientRect();
    const containerRect = mindmapContainer.getBoundingClientRect();
    
    menu.style.top = `${btnRect.bottom - containerRect.top + 5}px`;
    menu.style.left = `${btnRect.left - containerRect.left}px`;
    
    // 添加到容器
    mindmapContainer.appendChild(menu);
    
    // 点击其他地方关闭菜单
    document.addEventListener('click', function closeMenuHandler(e) {
        if (!menu.contains(e.target) && !levelBtn.contains(e.target)) {
            menu.remove();
            document.removeEventListener('click', closeMenuHandler);
        }
    });
}

// 根据内容自动调整节点尺寸
function updateNodeSize(node) {
    const contentArea = node.querySelector('.mindmap-node-content-area');
    const contentDisplay = node.querySelector('.mindmap-node-content-display');
    const textarea = node.querySelector('.mindmap-node-textarea');
    const innerContainer = node.querySelector('.mindmap-node-inner');
    const header = node.querySelector('.mindmap-node-header');
    const title = header ? header.querySelector('h3') : null;
    
    // 设置最大宽度，确保有足够的空间显示内容
    const maxWidth = 500;
    innerContainer.style.maxWidth = `${maxWidth}px`;
    
    // 根据内容类型计算高度
    if (contentDisplay && contentDisplay.style.display !== 'none') {
        // 只读模式：创建临时元素测量文本尺寸
        const tempDiv = document.createElement('div');
        tempDiv.className = 'mindmap-node-content-display';
        tempDiv.style.position = 'absolute';
        tempDiv.style.visibility = 'hidden';
        tempDiv.style.width = `${maxWidth - 60}px`; // 减去padding和边距
        tempDiv.style.whiteSpace = 'normal';
        tempDiv.style.wordWrap = 'break-word';
        tempDiv.style.fontSize = '14px'; // 确保字体大小一致
        tempDiv.style.lineHeight = '1.5'; // 确保行高一致
        tempDiv.textContent = contentDisplay.textContent;
        
        document.body.appendChild(tempDiv);
        
        // 设置内容区域高度，确保至少有60px（默认高度）
        const height = tempDiv.offsetHeight + 20; // 加上边距
        contentArea.style.minHeight = `${Math.max(height, 60)}px`;
        
        document.body.removeChild(tempDiv);
    } else if (textarea && textarea.style.display !== 'none') {
        // 编辑模式：使用文本框高度
        contentArea.style.minHeight = `${textarea.offsetHeight + 30}px`; // 额外空间用于按钮
    }
    
    // 确保标题内容不被截断
    if (title) {
        title.style.textOverflow = 'clip'; // 防止截断显示...
        title.style.whiteSpace = 'normal'; // 允许标题换行
        title.style.wordWrap = 'break-word';
    }
    
    // 让节点容器适应内容
    node.style.minHeight = `${innerContainer.offsetHeight + 10}px`;
    node.style.width = 'auto'; // 让节点宽度自适应内容
    
    // 添加轻微延迟再次调整，确保DOM更新完成
    setTimeout(() => {
        if (document.body.contains(node)) {
            node.style.minHeight = `${innerContainer.offsetHeight + 10}px`;
        }
    }, 50);
}

// 辅助函数：转义XPath字符串中的特殊字符
function escapeXPathString(str) {
    const escapeMap = {
        '"': '""',
        "'": "''",
        '\n': '\\n',
        '\r': '\\r',
        '\t': '\\t'
    };
    
    // 选择使用单引号还是双引号来包围字符串
    const hasSingleQuote = str.includes("'");
    const hasDoubleQuote = str.includes('"');
    
    if (hasSingleQuote && hasDoubleQuote) {
        // 如果同时有单引号和双引号，使用双引号并转义内部的双引号
        return '"' + str.replace(/["\n\r\t]/g, match => escapeMap[match]) + '"';
    } else if (hasSingleQuote) {
        // 如果只有单引号，使用双引号
        return '"' + str.replace(/["\n\r\t]/g, match => escapeMap[match]) + '"';
    } else {
        // 默认使用单引号
        return "'" + str.replace(/[\n\r\t]/g, match => escapeMap[match]) + "'";
    }
}

// 跳转到对应的文本位置
function jumpToTextByAnnotationId(annotationId) {
    console.log('开始跳转到文本位置，annotationId:', annotationId);
    
    // 找到对应的注释数据
    const annotation = annotations.find(a => a.id === annotationId);
    
    if (!annotation) {
        console.warn('未找到对应的注释:', annotationId);
        return;
    }
    
    console.log('找到注释数据:', annotation);
    
    // 清除之前可能存在的所有高亮元素
    clearAllHighlightActive();
    
    // 强制切换到文本视图
    if (currentView !== 'text') {
        console.log('强制切换到文本视图');
        switchView('text');
    }
    
    // 确保视图切换完成后再执行滚动
    setTimeout(() => {
        // 创建一个临时的标记元素用于滚动测试
        let tempMarker = null;
        let targetElement = null;
        
        // 优先使用最直接的方法查找元素
        try {
            // 方法1: 通过highlightElement引用查找
            console.log('尝试方法1: 通过highlightElement引用查找');
            if (annotation.highlightElement && document.body.contains(annotation.highlightElement)) {
                targetElement = annotation.highlightElement;
                console.log('方法1成功: 找到highlightElement');
            }
            
            // 方法2: 如果方法1失败，尝试通过文本内容查找
            if (!targetElement) {
                console.log('尝试方法2: 通过文本内容查找');
                const textContainer = document.querySelector('.text-content');
                if (textContainer) {
                    // 提取用于搜索的文本片段，避免过长
                    const searchText = annotation.text.length > 30 ? annotation.text.substring(0, 30) : annotation.text;
                    console.log('搜索文本:', searchText);
                    
                    // 使用更简单的文本查找方法，提高可靠性
                    const allElements = textContainer.querySelectorAll('p, div, span');
                    for (let i = 0; i < allElements.length; i++) {
                        if (allElements[i].textContent && allElements[i].textContent.includes(searchText)) {
                            targetElement = allElements[i];
                            console.log('方法2成功: 通过遍历找到包含文本的元素');
                            break;
                        }
                    }
                }
            }
            
            // 方法3: 如果方法2失败，创建一个临时元素作为目标
            if (!targetElement) {
                console.log('尝试方法3: 创建临时元素作为目标');
                // 找到文本内容容器
                const textContainer = document.querySelector('.text-content');
                if (textContainer) {
                    // 创建临时标记
                    tempMarker = document.createElement('div');
                    tempMarker.id = 'temp-scroll-marker';
                    tempMarker.style.position = 'relative';
                    tempMarker.style.height = '1px';
                    tempMarker.style.backgroundColor = 'transparent';
                    tempMarker.textContent = ' ';
                    
                    // 将临时标记添加到文本内容的开始位置
                    textContainer.insertBefore(tempMarker, textContainer.firstChild);
                    targetElement = tempMarker;
                    console.log('方法3成功: 创建了临时标记元素');
                }
            }
            
            // 如果找到了目标元素，执行滚动和高亮
            if (targetElement && document.body.contains(targetElement)) {
                console.log('找到目标元素，执行滚动和高亮');
                
                // 确保元素可见
                targetElement.style.visibility = 'visible';
                targetElement.style.display = 'block';
                
                // 如果不是临时标记，添加虚线框样式和高亮活动状态
                if (tempMarker !== targetElement) {
                    // 添加虚线框样式和高亮活动状态
                    targetElement.classList.add('annotated-text', 'highlight-active');
                    
                    // 记录当前高亮元素，用于快速访问
                    currentHighlightedElement = targetElement;
                }
                
                // 使用可靠的滚动方法
                try {
                    console.log('执行滚动操作');
                    
                    // 使用简单直接的滚动方式
                    targetElement.scrollIntoView({block: 'center', inline: 'center', behavior: 'smooth'});
                    
                    // 增强滚动效果，确保元素居中
                    setTimeout(() => {
                        if (document.body.contains(targetElement)) {
                            console.log('执行第二次滚动');
                            targetElement.scrollIntoView({block: 'center', inline: 'center'});
                        }
                    }, 300);
                    
                    // 添加闪烁效果（仅对非临时元素）
                    if (tempMarker !== targetElement) {
                        // 闪烁效果 - 虚线框高亮闪烁
                        let flashCount = 0;
                        const flashInterval = setInterval(() => {
                            if (targetElement && document.body.contains(targetElement)) {
                                targetElement.classList.toggle('flash-highlight');
                                flashCount++;
                                
                                if (flashCount >= 6) { // 闪烁3次
                                    clearInterval(flashInterval);
                                    targetElement.classList.remove('flash-highlight');
                                }
                            } else {
                                clearInterval(flashInterval);
                            }
                        }, 300);
                        
                        // 设置点击释放高亮的功能
                        console.log('设置点击释放高亮功能');
                        document.addEventListener('click', handleDocumentClickForReleaseHighlight);
                    }
                    
                    // 如果使用了临时标记，在一段时间后移除
                    if (tempMarker) {
                        setTimeout(() => {
                            if (document.body.contains(tempMarker)) {
                                tempMarker.remove();
                            }
                        }, 3000);
                    }
                    
                } catch (error) {
                    console.error('滚动到元素时出错:', error);
                }
                
            } else {
                console.error('无法找到或访问目标元素');
            }
            
        } catch (error) {
            console.error('跳转过程中发生错误:', error);
            // 清理临时标记
            if (tempMarker && document.body.contains(tempMarker)) {
                tempMarker.remove();
            }
        }
    }, 500); // 给视图切换留出足够时间
}

// 辅助函数：转义XPath字符串中的特殊字符
function escapeXPathString(str) {
    if (!str) return '';
    const quotes = str.match(/'/g);
    if (!quotes) return `'${str}'`;
    return `concat(${str.split("'").map((part, i) => 
        i === 0 ? `'${part}'` : i % 2 === 0 ? `"${part}"` : `'${part}'`
    ).join(', "", ')})`;
}

// 清除所有激活的高亮元素
function clearAllHighlightActive() {
    const activeElements = document.querySelectorAll('.highlight-active');
    activeElements.forEach(el => {
        el.classList.remove('highlight-active');
        el.style.opacity = '1';
    });
    
    // 移除文档点击事件监听器
    document.removeEventListener('click', handleDocumentClickForReleaseHighlight);
}

// 处理文档点击事件以释放高亮
function handleDocumentClickForReleaseHighlight(e) {
    // 检查点击是否发生在文本内容区域或PDF容器内
    const textContainer = document.querySelector('.text-content');
    const pdfContainer = document.querySelector('.pdf-container');
    
    // 如果点击在阅读器区域内（文本或PDF），立即释放高亮状态
    if ((textContainer && textContainer.contains(e.target)) || 
        (pdfContainer && pdfContainer.contains(e.target))) {
        console.log('在阅读器范围内点击，立即释放高亮');
        
        // 立即执行清除操作，不延迟
        clearAllHighlightActive();
    }
}

// 处理内联编辑
function handleInlineEdit(e) {
    const index = parseInt(e.target.dataset.index);
    const field = e.target.dataset.field;
    const value = e.target.value.trim();
    
    if (value && index >= 0 && index < annotations.length) {
        annotations[index][field] = value;
    }
    
    updateMindmap();
}

// 处理级别变更
function handleLevelChange(e) {
    const index = parseInt(e.target.dataset.index);
    const level = parseInt(e.target.value);
    
    if (index >= 0 && index < annotations.length) {
        annotations[index].level = level;
    }
    
    updateMindmap();
}

// 显示编辑节点弹窗
function showEditNodePopup(index) {
    const annotation = annotations[index];
    if (!annotation) return;
    
    editNodeTitle.value = annotation.annotation;
    editNodeLevel.value = annotation.level;
    
    // 保存当前编辑的索引
    editNodePopup.dataset.index = index;
    
    const rect = getSelectedTextPosition();
    editNodePopup.style.top = `${rect.bottom + 10}px`;
    editNodePopup.style.left = `${rect.left}px`;
    editNodePopup.classList.remove('hidden');
    editNodeTitle.focus();
}

// 隐藏编辑节点弹窗
function hideEditNodePopup() {
    editNodePopup.classList.add('hidden');
}

// 保存编辑的节点
function saveEditedNode() {
    const index = parseInt(editNodePopup.dataset.index);
    if (index >= 0 && index < annotations.length) {
        annotations[index].annotation = editNodeTitle.value.trim();
        annotations[index].level = parseInt(editNodeLevel.value);
        
        updateMindmap();
        saveAnnotations(); // 保存到本地存储
        hideEditNodePopup();
    }
}

// 初始化页面
function init() {
    // 默认选中第一个高亮颜色
    highlightColorBtns[0].classList.add('ring-2', 'ring-primary');
    
    // 从本地存储加载思维导图数据
    loadAnnotations();
    
    // 初始化思维导图
    updateMindmap();
    
    // 初始化时显示工具栏
    showToolbar();
    
    // 初始化工具栏拖动功能
    initToolbarDragging();
}

// 初始化工具栏拖动功能
function initToolbarDragging() {
    let isDragging = false;
    let offsetX, offsetY;
    
    // 确保工具栏元素存在
    if (!toolbar) {
        console.error('工具栏元素不存在');
        return;
    }
    
    // 添加拖动把手样式
    const dragHandle = document.createElement('div');
    dragHandle.className = 'absolute top-0 left-0 right-0 h-4 bg-gray-100 rounded-t-lg cursor-move';
    dragHandle.style.opacity = '0.5';
    dragHandle.title = '拖动工具栏';
    
    // 确保工具栏有相对定位
    toolbar.style.position = 'fixed';
    toolbar.style.userSelect = 'none';
    toolbar.style.top = '80px'; // 初始位置
    toolbar.style.left = '16px'; // 初始位置
    toolbar.style.zIndex = '40'; // 设置默认z-index
    toolbar.style.boxShadow = '0 2px 10px rgba(0,0,0,0.1)';
    
    // 在工具栏顶部添加拖动区域
    if (toolbar.firstChild) {
        toolbar.insertBefore(dragHandle, toolbar.firstChild);
    } else {
        toolbar.appendChild(dragHandle);
    }
    
    // 鼠标按下事件 - 开始拖动
    dragHandle.addEventListener('mousedown', function(e) {
        isDragging = true;
        
        // 计算鼠标相对于工具栏的偏移量
        const toolbarRect = toolbar.getBoundingClientRect();
        offsetX = e.clientX - toolbarRect.left;
        offsetY = e.clientY - toolbarRect.top;
        
        // 增加鼠标样式和z-index
        document.body.style.cursor = 'move';
        toolbar.style.zIndex = '50';
        
        // 阻止文本选择
        e.preventDefault();
    });
    
    // 鼠标移动事件 - 拖动工具栏
    document.addEventListener('mousemove', function(e) {
        if (!isDragging) return;
        
        // 计算新位置，确保工具栏不会超出视口
        const newX = e.clientX - offsetX;
        const newY = e.clientY - offsetY;
        
        // 确保工具栏在视口内
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;
        const toolbarWidth = toolbar.offsetWidth;
        const toolbarHeight = toolbar.offsetHeight;
        
        const clampedX = Math.max(0, Math.min(newX, viewportWidth - toolbarWidth));
        const clampedY = Math.max(0, Math.min(newY, viewportHeight - toolbarHeight));
        
        // 更新工具栏位置
        toolbar.style.left = `${clampedX}px`;
        toolbar.style.top = `${clampedY}px`;
        
        // 移除transform样式，避免冲突
        toolbar.style.transform = 'none';
    });
    
    // 鼠标松开事件 - 结束拖动
    document.addEventListener('mouseup', function() {
        if (isDragging) {
            isDragging = false;
            document.body.style.cursor = 'default';
            toolbar.style.zIndex = '40'; // 恢复默认z-index
        }
    });
    
    // 鼠标离开页面事件 - 结束拖动
    document.addEventListener('mouseleave', function() {
        if (isDragging) {
            isDragging = false;
            document.body.style.cursor = 'default';
            toolbar.style.zIndex = '40'; // 恢复默认z-index
        }
    });
    
    console.log('工具栏拖动功能已初始化');
}

// 页面加载完成后初始化
window.addEventListener('DOMContentLoaded', init);

// 点击页面其他区域关闭弹窗但不关闭工具栏
document.addEventListener('click', function(event) {
    if (!toolbar.contains(event.target) && 
        !annotationPopup.contains(event.target) && 
        !editNodePopup.contains(event.target) &&
        !event.target.classList.contains('text-content')) {
        // 移除高亮活动状态
        if (selectedTextElement) {
            selectedTextElement.classList.remove('highlight-active');
        }
        hideAnnotationPopup();
        hideEditNodePopup();
    }
});

// 保存思维导图数据到本地存储
function saveAnnotations() {
    try {
        // 过滤掉包含DOM元素引用的属性，因为它们不能被序列化
        const serializableAnnotations = annotations.map(annotation => {
            const serializable = {...annotation};
            // 移除不能被序列化的DOM元素引用
            if (serializable.highlightElement) {
                delete serializable.highlightElement;
            }
            return serializable;
        });
        
        // 保存到localStorage
        localStorage.setItem('pdfReaderAnnotations', JSON.stringify(serializableAnnotations));
    } catch (error) {
        console.error('保存注释到本地存储失败:', error);
    }
}

// 从本地存储加载思维导图数据
function loadAnnotations() {
    try {
        const savedAnnotations = localStorage.getItem('pdfReaderAnnotations');
        if (savedAnnotations) {
            annotations = JSON.parse(savedAnnotations);
            // 注意：highlightElement引用会丢失，需要在页面加载后重新建立关联
        }
    } catch (error) {
        console.error('从本地存储加载注释失败:', error);
        annotations = [];
    }
}