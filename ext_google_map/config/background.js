

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
    if (message.state === "workNow") {
        chrome.tabs.query({url: '*://www.google.com/*'}, async function(tabs) {
            chrome.scripting.executeScript({
                target: {tabId: tabs[0].id},
                function :async ()=>{
                    let data = []


                    alert('hey')
                    try{
                        let list_items = document.querySelectorAll('[class="Nv2PK Q2HXcd THOPZb "]')
                        for(let i=0 ; i < list_items.length; i++){
                            let title = list_items[i].getElementsByClassName("fontHeadlineSmall")[0].textContent
    
                            let phone_block = list_items[i].querySelector('[class="UsdlK"]')
                            let phone;
                            if(phone_block != null){
                                phone = phone_block.textContent.trim()
                            }
    
                            let rate_number_block = list_items[i].querySelector('[class="UY7F9"]')
                            let rate_number;
                            if(rate_number_block != null){
                                rate_number = rate_number_block.textContent.trim()
                            }
    
                            let rate_block = list_items[i].querySelector('[class="MW4etd"]')
                            let rate;
                            if(rate_block != null){
                                rate = rate_block.textContent.trim()
                            }
    
                            let url_direction_block = list_items[i].querySelector('[class="hfpxzc"]')
                            let url_direction;
                            if(url_direction_block != null){
                                url_direction = url_direction_block.getAttribute('href')
                            }
                            
                            let lat ;
                            let lon ;
                            let fb_url;
                            let inst_url;
                            let linkedin_url ;
                            let contactus_url ;
    
                            let latLonMatch = url_direction.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
                            if (latLonMatch) {
                                lat = parseFloat(latLonMatch[1]); 
                                lon = parseFloat(latLonMatch[2]); 
    
                            } else {
                                console.log("Latitude and Longitude not found in the URL.");
                            }
                            let website;
    
                            data.push({
                                'title' : title,
                                'phone' : phone,
                                'number_stars' : rate_number,
                                'rate' : rate,
                                'lat' : lat,
                                'lon' : lon,
                                'website' : website,
                                'fb' : fb_url,
                                'insta' : inst_url,
                                'linkedin' : linkedin_url,
                                'contactus' : contactus_url,
                                'url' : url_direction
                            })
    
                        }
                    }catch{}

                    try {
                        let list_items_websites = document.querySelectorAll('[class="Nv2PK tH5CWc THOPZb "]')
                        for(let i=0 ; i < list_items_websites.length; i++){
                            let title = list_items_websites[i].getElementsByClassName("fontHeadlineSmall")[0].textContent
                            console.log("1");
    
                            let phone_block = list_items_websites[i].querySelector('[class="UsdlK"]')
                            let phone;
                            if(phone_block != null){
                                phone = phone_block.textContent.trim()
                            }
                            console.log("1");
    
                            let rate_number_block = list_items_websites[i].querySelector('[class="UY7F9"]')
                            let rate_number;
                            if(rate_number_block != null){
                                rate_number = rate_number_block.textContent.trim()
                            }
                            console.log("1");
    
                            let rate_block = list_items_websites[i].querySelector('[class="MW4etd"]')
                            let rate;
                            if(rate_block != null){
                                rate = rate_block.textContent.trim()
                            }
                            console.log("1");
    
                            let url_direction_block = list_items_websites[i].querySelector('[class="hfpxzc"]')
                            let url_direction;
                            if(url_direction_block != null){
                                url_direction = url_direction_block.getAttribute('href')
                            }
                            console.log("1");
                            
                            let lat ;
                            let lon ;
                            let fb_url;
                            let inst_url;
                            let linkedin_url ;
                            let contactus_url ;
                            console.log(list_items_websites[i]);
    
                            let latLonMatch = url_direction.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
                            if (latLonMatch) {
                                lat = parseFloat(latLonMatch[1]); 
                                lon = parseFloat(latLonMatch[2]); 
    
                            } else {
                                console.log("Latitude and Longitude not found in the URL.");
                            }
                            let website_block = list_items_websites[i].querySelector('[class="lcr4fd S9kvJb "]')
                            let website;
                            console.log(website_block);
                            
                            if(website_block != null){
                                website = website_block.getAttribute('href')
                                if(website.includes('facebook') || website.includes('twitter') || website.includes('linkedin') || website.includes('x.com') || website.includes('reddit')){
                                
                                }else{
    
        
                                }
                            }
    
                            data.push({
                                'title' : title,
                                'phone' : phone,
                                'number_stars' : rate_number,
                                'rate' : rate,
                                'lat' : lat,
                                'lon' : lon,
                                'website' : website,
                                'fb' : fb_url,
                                'insta' : inst_url,
                                'linkedin' : linkedin_url,
                                'contactus' : contactus_url,
                                'url' : url_direction
                            })
                            
    
                        }
                        console.log(data);
                    } catch (error) {
                        
                    }

                    
                    try {
                        let list_items_websites_2 = document.querySelectorAll('[class="Nv2PK THOPZb CpccDe "]')
                        console.log(list_items_websites_2);
                        
                        for(let i=0 ; i < list_items_websites_2.length; i++){
                            let title = list_items_websites_2[i].getElementsByClassName("fontHeadlineSmall")[0].textContent
                            console.log("1");

                            let phone_block = list_items_websites_2[i].querySelector('[class="UsdlK"]')
                            let phone;
                            if(phone_block != null){
                                phone = phone_block.textContent.trim()
                            }
                            console.log("1");

                            let rate_number_block = list_items_websites_2[i].querySelector('[class="UY7F9"]')
                            let rate_number;
                            if(rate_number_block != null){
                                rate_number = rate_number_block.textContent.trim()
                            }
                            console.log("1");

                            let rate_block = list_items_websites_2[i].querySelector('[class="MW4etd"]')
                            let rate;
                            if(rate_block != null){
                                rate = rate_block.textContent.trim()
                            }
                            console.log("1");

                            let url_direction_block = list_items_websites_2[i].querySelector('[class="hfpxzc"]')
                            let url_direction;
                            if(url_direction_block != null){
                                url_direction = url_direction_block.getAttribute('href')
                            }
                            console.log("1");
                            
                            let lat ;
                            let lon ;
                            let fb_url;
                            let inst_url;
                            let linkedin_url ;
                            let contactus_url ;
                            console.log(list_items_websites_2[i]);

                            let latLonMatch = url_direction.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
                            if (latLonMatch) {
                                lat = parseFloat(latLonMatch[1]); 
                                lon = parseFloat(latLonMatch[2]); 

                            } else {
                                console.log("Latitude and Longitude not found in the URL.");
                            }
                            let website_block = list_items_websites_2[i].querySelector('[class="lcr4fd S9kvJb "]')
                            let website;
                            console.log(website_block);
                            
                            if(website_block != null){
                                website = website_block.getAttribute('href')
                                if(website.includes('facebook') || website.includes('twitter') || website.includes('linkedin') || website.includes('x.com') || website.includes('reddit')){
                                
                                }else{

        
                                }
                            }

                            data.push({
                                'title' : title,
                                'phone' : phone,
                                'number_stars' : rate_number,
                                'rate' : rate,
                                'lat' : lat,
                                'lon' : lon,
                                'website' : website,
                                'fb' : fb_url,
                                'insta' : inst_url,
                                'linkedin' : linkedin_url,
                                'contactus' : contactus_url,
                                'url' : url_direction
                            })
                            

                        }
                    } catch (error) {
                        
                    }
                    
                    chrome.runtime.sendMessage({'state' : 'showNew' , 'data' : data})
                        
                },
                args : []
            })
        })
        
    }
    else if(message.state == 'sendTo'){
        console.log(message);
        
        socket.send(JSON.stringify({'state' : 'click' , 'x' : message.x + 120 , 'y' : message.y + 90}))

    }
});
